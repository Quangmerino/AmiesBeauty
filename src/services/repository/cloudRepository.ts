import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  increment,
  query,
  runTransaction as transact,
  type Transaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentReference,
  type Firestore,
  type UpdateData,
  type DocumentData,
} from 'firebase/firestore';
import type {
  AppSettings,
  Customer,
  CustomerPackage,
  CustomerPhoto,
  ExpenseRecord,
  ExportDataPayload,
  PaymentRecord,
  ServiceTemplate,
  SessionLog,
  SpaAppointment,
  SpaProduct,
} from '../../types/models';
import { getFirebaseServices, hasFirebaseConfig } from '../firebase/config';
import { DEFAULT_SERVICES, DEFAULT_SETTINGS } from './defaults';
import type { DataRepository, WriteOp } from './types';
import { assertCurrentAppointment, checkin, editPackage, undoCheckin, writeAppointment } from './sessionTransactions';
import { cancelPayment, collectPayment } from './paymentTransactions';
import { getDoc, getDocs, getDocsFromServer } from './sparkReads';
import { charge, ensureBudget, importCost } from '../../utils/sparkBudget';
import {
  publicContact, publicService, publicProduct, canonical, catalogChanges, type CatalogGroup, type PublicItem,
} from '../../utils/publicCatalog';
import { stripUndefined } from '../../utils/firestore';

export { hasFirebaseConfig as hasCloudConfig };

const BATCH_LIMIT = 400;

// Tính cả lần thử lại để chừa dư địa khi hai thiết bị cùng thao tác.
function runTransaction<T>(db: Firestore, cost: { reads: number; writes: number; deletes?: number },
  work: (tx: Transaction) => Promise<T>) {
  return transact(db, tx => {
    charge({ ...cost, bytes: cost.reads * 1024 });
    return work(tx);
  });
}

async function commitSets(
  db: Firestore,
  items: { ref: DocumentReference; data: Record<string, unknown> }[]
): Promise<void> {
  const encoder = new TextEncoder();
  let batch = writeBatch(db);
  let bytes = 0;
  let count = 0;
  for (const item of items) {
    const size = encoder.encode(JSON.stringify(item.data)).length;
    if (count >= BATCH_LIMIT || bytes + size > 7 * 1024 ** 2) {
      if (count) await batch.commit();
      batch = writeBatch(db);
      bytes = 0;
      count = 0;
    }
    batch.set(item.ref, item.data);
    bytes += size;
    count++;
  }
  if (count) await batch.commit();
}

export class CloudRepository implements DataRepository {
  private readonly serverOnly: boolean;
  private readonly readDocs: typeof getDocs;

  constructor(serverOnly = false) {
    this.serverOnly = serverOnly;
    this.readDocs = serverOnly ? getDocsFromServer : getDocs;
  }

  private get db(): Firestore {
    return getFirebaseServices().db;
  }

  async init(): Promise<AppSettings> {
    const settingsRef = doc(this.db, 'settings', 'main');
    const snap = await getDoc(settingsRef);
    if (!snap.exists()) {
      if (snap.metadata.fromCache) throw new Error('Cần kết nối mạng để khởi tạo dữ liệu.');
      const batch = writeBatch(this.db);
      batch.set(settingsRef, stripUndefined(DEFAULT_SETTINGS));
      // Chỉ tạo dịch vụ mẫu khi chưa có dịch vụ nào — tránh ghi đè dịch vụ đã sửa
      const existingServices = await getDocsFromServer(collection(this.db, 'services'), 1);
      if (existingServices.empty) {
        for (const srv of DEFAULT_SERVICES) {
          batch.set(doc(this.db, 'services', srv.id), stripUndefined(srv));
        }
      }
      charge({ writes: 1 + (existingServices.empty ? DEFAULT_SERVICES.length : 0) });
      await batch.commit();
      return DEFAULT_SETTINGS;
    }
    return this.normalizeSettings(snap.data());
  }

  /** Ghi nhiều document trong 1 lần commit (tất cả thành công hoặc không gì thay đổi) */
  async writeAll(ops: WriteOp[]): Promise<void> {
    if (ops.length === 0) return;
    const batch = writeBatch(this.db);
    for (const op of ops) {
      const ref = doc(this.db, op.path.join('/'));
      if (op.type === 'set') batch.set(ref, stripUndefined(op.data));
      else if (op.type === 'update') batch.update(ref, op.data as UpdateData<DocumentData>);
      else batch.delete(ref);
    }
    const deletes = ops.filter(op => op.type === 'delete').length;
    charge({ writes: ops.length - deletes, deletes });
    await batch.commit();
  }

  // Khách đã có hồ sơ: kiểm tra còn tồn tại và cập nhật lần ghé trong cùng giao dịch.
  async writeForCustomer(customerId: string, ops: WriteOp[], visitDate?: string) {
    const db = this.db;
    const customer = doc(db, 'customers', customerId);
    return runTransaction(db, { reads: 1, writes: ops.length + (visitDate ? 1 : 0) }, async tx => {
      const snapshot = await tx.get(customer);
      if (!snapshot.exists()) throw new Error('Khách không còn tồn tại. Vui lòng tải lại danh sách.');
      const lastVisit = snapshot.data().lastVisitDate as string | undefined;
      for (const op of ops) {
        if (op.type !== 'set' || !('customerId' in op.data) || op.data.customerId !== customerId) {
          throw new Error('Giao dịch không khớp với khách đã chọn.');
        }
        tx.set(doc(db, op.path.join('/')), stripUndefined(op.data));
      }
      if (visitDate && (!lastVisit || lastVisit < visitDate)) {
        tx.update(customer, { lastVisitDate: visitDate });
        return visitDate;
      }
      return lastVisit;
    });
  }

  async incrementPackageField(
    pkgId: string,
    field: 'usedSessions' | 'paidAmount',
    delta: number
  ): Promise<void> {
    charge({ writes: 1 });
    await updateDoc(doc(this.db, 'packages', pkgId), { [field]: increment(delta) });
  }

  async getSettings(): Promise<AppSettings> {
    const snap = await getDoc(doc(this.db, 'settings', 'main'), this.serverOnly);
    if (!snap.exists()) return DEFAULT_SETTINGS;
    return this.normalizeSettings(snap.data());
  }

  private normalizeSettings(raw: Partial<AppSettings>): AppSettings {
    return {
      spaName: raw.spaName || DEFAULT_SETTINGS.spaName,
      spaPhone: raw.spaPhone ?? DEFAULT_SETTINGS.spaPhone,
      spaZaloPhone: raw.spaZaloPhone ?? DEFAULT_SETTINGS.spaZaloPhone,
      spaAddress: raw.spaAddress,
      technicians: raw.technicians || [],
    };
  }

  async saveSettings(settings: AppSettings): Promise<void> {
    const batch = writeBatch(this.db);
    batch.set(doc(this.db, 'settings', 'main'), stripUndefined(settings));
    batch.set(
      doc(this.db, 'publicCatalog', 'contact', 'items', 'main'),
      publicContact(settings)
    );
    charge({ writes: 2 });
    await batch.commit();
  }

  async listServices(): Promise<ServiceTemplate[]> {
    const snap = await this.readDocs(collection(this.db, 'services'));
    return snap.docs
      .map((d) => d.data() as ServiceTemplate)
      .sort((a, b) => (b.displayPriority || 0) - (a.displayPriority || 0));
  }

  async saveService(service: ServiceTemplate): Promise<void> {
    const batch = writeBatch(this.db);
    batch.set(doc(this.db, 'services', service.id), stripUndefined(service));
    const ref = doc(this.db, 'publicCatalog', 'services', 'items', service.id);
    if (service.isPublished) batch.set(ref, publicService(service));
    else batch.delete(ref);
    charge(service.isPublished ? { writes: 2 } : { writes: 1, deletes: 1 });
    await batch.commit();
  }

  async deleteService(id: string): Promise<void> {
    const batch = writeBatch(this.db);
    batch.delete(doc(this.db, 'services', id));
    batch.delete(doc(this.db, 'publicCatalog', 'services', 'items', id));
    charge({ deletes: 2 });
    await batch.commit();
  }

  async listProducts(): Promise<SpaProduct[]> {
    const snap = await this.readDocs(collection(this.db, 'products'));
    return snap.docs
      .map((d) => d.data() as SpaProduct)
      .sort((a, b) => (b.displayPriority || 0) - (a.displayPriority || 0));
  }

  async saveProduct(value: SpaProduct): Promise<void> {
    const batch = writeBatch(this.db);
    batch.set(doc(this.db, 'products', value.id), stripUndefined(value));
    const ref = doc(this.db, 'publicCatalog', 'products', 'items', value.id);
    if (value.isPublished) batch.set(ref, publicProduct(value));
    else batch.delete(ref);
    charge(value.isPublished ? { writes: 2 } : { writes: 1, deletes: 1 });
    await batch.commit();
  }

  async deleteProduct(id: string): Promise<void> {
    const batch = writeBatch(this.db);
    batch.delete(doc(this.db, 'products', id));
    batch.delete(doc(this.db, 'publicCatalog', 'products', 'items', id));
    charge({ deletes: 2 });
    await batch.commit();
  }

  async syncPublicCatalog(settings: AppSettings, services: ServiceTemplate[], products: SpaProduct[]) {
    const db = this.db;
    const groups: [CatalogGroup, Map<string, PublicItem>][] = [
      ['contact', new Map([['main', publicContact(settings)]])],
      ['services', new Map(services.filter(s => s.isPublished).map(s => [s.id, publicService(s)]))],
      ['products', new Map(products.filter(p => p.isPublished).map(p => [p.id, publicProduct(p)]))],
    ];
    const changes: { group: CatalogGroup; id: string; target?: PublicItem; name: string }[] = [];
    for (const [group, expected] of groups) {
      const snapshot = await getDocsFromServer(collection(db, 'publicCatalog', group, 'items'));
      const current = new Map(snapshot.docs.map(d => [d.id, d.data()]));
      for (const id of catalogChanges(expected, current)) {
        if (group === 'contact' && id !== 'main') continue;
        const target = expected.get(id);
        const name = group === 'contact' ? 'Liên hệ spa' : String(target?.name || current.get(id)?.name || id);
        changes.push({ group, id, target, name });
      }
    }
    const writes = changes.filter(c => c.target).length;
    ensureBudget({ reads: changes.length, writes, deletes: changes.length - writes });
    let completed = 0;
    for (const { group, id, target, name } of changes) {
      try {
        // Xác minh bản gốc trước khi ghi để tab cũ không xóa mục vừa được máy khác bật.
        await runTransaction(db, { reads: 1, writes: target ? 1 : 0, deletes: target ? 0 : 1 }, async tx => {
          const ref = doc(db, 'publicCatalog', group, 'items', id);
          const source = (await tx.get(doc(db, group === 'contact' ? 'settings' : group, id))).data();
          const actual = group === 'contact'
            ? source && publicContact(source as AppSettings)
            : source?.isPublished
              ? group === 'services' ? publicService(source as ServiceTemplate) : publicProduct(source as SpaProduct)
              : undefined;
          if (canonical(actual) !== canonical(target)) {
            throw new Error('Dữ liệu đã thay đổi. Vui lòng tải lại danh mục.');
          }
          if (target) tx.set(ref, target);
          else tx.delete(ref);
        });
        completed++;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Vui lòng thử lại.';
        throw new Error('Đã đồng bộ ' + completed + '/' + changes.length + '. Dừng tại “' + name + '”. ' + message);
      }
    }
    return completed;
  }

  async listCustomers(): Promise<Customer[]> {
    const snap = await this.readDocs(collection(this.db, 'customers'));
    const list = snap.docs.map((d) => d.data() as Customer);
    return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async patchCustomer(id: string, fields: Partial<Customer>): Promise<void> {
    const { skinPhotos: _ignored, ...rest } = fields;
    if (!Object.keys(rest).length) return;
    const patch = Object.fromEntries(Object.entries(rest).map(([key, value]) =>
      [key, value === undefined ? deleteField() : value]
    ));
    charge({ writes: 1 });
    await updateDoc(doc(this.db, 'customers', id), stripUndefined(patch) as UpdateData<DocumentData>);
  }

  async deleteCustomer(id: string) {
    return this.removeHistory('customers', id);
  }

  private async removeHistory(group: 'customers' | 'packages', id: string) {
    const customer = group === 'customers';
    const field = customer ? 'customerId' : 'packageId';
    const related = (name: string) =>
      getDocsFromServer(query(collection(this.db, name), where(field, '==', id)));
    const [logs, payments, appointments, photos, packages] = await Promise.all([
      related('sessionLogs'), related('payments'), related('appointments'),
      customer ? getDocsFromServer(collection(this.db, 'customers', id, 'photos')) : null,
      customer ? related('packages') : null,
    ]);
    const ids = new Set(appointments.docs.map(d => d.id));
    // Lịch cũ có thể chỉ lưu checkinLogId khi nhận diện khách theo số điện thoại.
    const linked = new Set(appointments.docs.map(d => d.data().checkinLogId));
    const remaining = logs.docs.map(d => d.id).filter(logId => !linked.has(logId));
    for (let i = 0; i < remaining.length; i += 30) {
      const matches = await getDocsFromServer(query(collection(this.db, 'appointments'),
        where('checkinLogId', 'in', remaining.slice(i, i + 30))));
      for (const d of matches.docs) ids.add(d.id);
    }
    const ops: WriteOp[] = [];
    for (const d of payments.docs) {
      if (!d.data().orphaned) {
        ops.push({ type: 'update', path: ['payments', d.id], data: { orphaned: true } });
      }
    }
    for (const appointmentId of ids) {
      ops.push({ type: 'update', path: ['appointments', appointmentId], data: {
        ...(customer ? { customerId: null } : {}), packageId: null, checkinLogId: null,
      } });
    }
    const writes = ops.length;
    for (const d of photos?.docs ?? []) ops.push({ type: 'delete', path: ['customers', id, 'photos', d.id] });
    for (const d of logs.docs) ops.push({ type: 'delete', path: ['sessionLogs', d.id] });
    for (const d of packages?.docs ?? []) ops.push({ type: 'delete', path: ['packages', d.id] });
    // Xóa hồ sơ cuối cùng để có thể tiếp tục sau khi mất kết nối.
    ops.push({ type: 'delete', path: [group, id] });
    ensureBudget({ writes, deletes: ops.length - writes });
    for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
      try {
        await this.writeAll(ops.slice(i, i + BATCH_LIMIT));
      } catch (err) {
        if (!i) throw err;
        throw new Error('Đã xử lý một phần. Tải lại rồi chọn xóa lần nữa để hoàn tất.');
      }
    }
    return ids;
  }

  async listCustomerPhotos(customerId: string): Promise<CustomerPhoto[]> {
    const snap = await this.readDocs(collection(this.db, 'customers', customerId, 'photos'));
    const list = snap.docs.map((d) => d.data() as CustomerPhoto);
    return list.sort((a, b) => b.takenAt.localeCompare(a.takenAt));
  }

  async updatePhotoDetails(customerId: string, photoId: string, fields: Pick<CustomerPhoto, 'caption' | 'tag'>) {
    charge({ writes: 1 });
    await updateDoc(doc(this.db, 'customers', customerId, 'photos', photoId), {
      tag: fields.tag || 'progress',
      caption: fields.caption?.trim() || deleteField(),
    });
  }

  async saveCustomerPhoto(customerId: string, photo: CustomerPhoto): Promise<void> {
    charge({ writes: 1 });
    await setDoc(
      doc(this.db, 'customers', customerId, 'photos', photo.id),
      stripUndefined(photo)
    );
  }

  async deleteCustomerPhoto(customerId: string, photoId: string): Promise<void> {
    charge({ deletes: 1 });
    await deleteDoc(doc(this.db, 'customers', customerId, 'photos', photoId));
  }

  async listPackages(customerId?: string): Promise<CustomerPackage[]> {
    const ref = collection(this.db, 'packages');
    const q = customerId ? query(ref, where('customerId', '==', customerId)) : ref;
    const snap = await this.readDocs(q);
    return snap.docs.map((d) => d.data() as CustomerPackage);
  }

  async savePackage(pkg: CustomerPackage): Promise<void> {
    const db = this.db;
    await runTransaction(db, { reads: 1, writes: 1 }, tx => editPackage(db, tx, pkg));
  }

  async deletePackage(id: string) {
    return this.removeHistory('packages', id);
  }

  async checkin(pkg: CustomerPackage, log: SessionLog, photos: CustomerPhoto[], appointment?: SpaAppointment) {
    if (photos.reduce((size, p) => size + p.dataUrl.length, 0) > 7 * 1024 ** 2) {
      throw new Error('Ảnh đính kèm vượt 7 MiB. Vui lòng giảm số ảnh trước khi trừ buổi.');
    }
    const db = this.db;
    return runTransaction(db, {
      reads: appointment ? 4 : 3,
      writes: 3 + photos.length + (appointment ? 1 : 0),
    }, async tx => {
      const ref = doc(db, 'customers', pkg.customerId);
      const customer = await tx.get(ref);
      if (!customer.exists()) throw new Error('Khách không còn tồn tại. Vui lòng tải lại danh sách.');
      const lastVisit = customer.data().lastVisitDate as string | undefined;
      const result = await checkin(db, tx, pkg, log, photos, appointment);
      if (lastVisit && lastVisit >= log.date) return { ...result, lastVisit };
      tx.update(ref, { lastVisitDate: log.date });
      return { ...result, lastVisit: log.date };
    });
  }

  async undoCheckin(log: SessionLog) {
    const db = this.db;
    // Firestore Web chỉ đọc được từng document trong transaction. Tìm ID trước,
    // sau đó đọc lại từng liên kết và kiểm tra số buổi bên trong giao dịch.
    const [logs, photos, appointments] = await Promise.all([
      getDocsFromServer(query(collection(db, 'sessionLogs'), where('packageId', '==', log.packageId))),
      getDocsFromServer(query(collection(db, 'customers', log.customerId, 'photos'),
        where('sessionLogId', '==', log.id))),
      getDocsFromServer(query(collection(db, 'appointments'), where('checkinLogId', '==', log.id))),
    ]);
    if (logs.docs.some(d => d.id !== log.id && d.data().sessionNumber >= log.sessionNumber)) {
      throw new Error('Chỉ hoàn tác được buổi mới nhất của gói này.');
    }
    const previous = logs.docs.find(d => d.data().sessionNumber === log.sessionNumber - 1);
    return runTransaction(db, { reads: 3 + photos.docs.length + appointments.docs.length, writes: 1 + appointments.docs.length, deletes: 1 + photos.docs.length }, tx => undoCheckin(
      db, tx, log, previous?.id, photos.docs.map(d => d.id), appointments.docs.map(d => d.id)
    ));
  }

  async listSessionLogs(opts?: {
    customerId?: string;
    sinceDate?: string;
  }): Promise<SessionLog[]> {
    const ref = collection(this.db, 'sessionLogs');
    const q = opts?.customerId
      ? query(ref, where('customerId', '==', opts.customerId))
      : opts?.sinceDate
        ? query(ref, where('date', '>=', opts.sinceDate))
        : ref;
    const snap = await this.readDocs(q);
    const list = snap.docs.map((d) => d.data() as SessionLog);
    return list.sort((a, b) => {
      const cmp = b.date.localeCompare(a.date);
      return cmp !== 0 ? cmp : b.createdAt.localeCompare(a.createdAt);
    });
  }

  async saveSessionLog(log: SessionLog): Promise<void> {
    charge({ writes: 1 });
    await setDoc(doc(this.db, 'sessionLogs', log.id), stripUndefined(log));
  }

  async deleteSessionLog(id: string): Promise<void> {
    charge({ deletes: 1 });
    await deleteDoc(doc(this.db, 'sessionLogs', id));
  }

  async listPayments(opts?: {
    customerId?: string;
    sinceDate?: string;
  }): Promise<PaymentRecord[]> {
    const ref = collection(this.db, 'payments');
    const q = opts?.customerId
      ? query(ref, where('customerId', '==', opts.customerId))
      : opts?.sinceDate
        ? query(ref, where('paidAt', '>=', opts.sinceDate))
        : ref;
    const snap = await this.readDocs(q);
    const list = snap.docs.map((d) => d.data() as PaymentRecord);
    return list.sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  }

  async collectPayment(expected: CustomerPackage, payment: PaymentRecord): Promise<CustomerPackage> {
    const db = this.db;
    return runTransaction(db, { reads: 2, writes: 2 }, tx => collectPayment(db, tx, expected, payment));
  }

  async saveQuickSale(payment: PaymentRecord): Promise<string | undefined> {
    if (payment.customerId) {
      return this.writeForCustomer(payment.customerId, [
        { type: 'set', path: ['payments', payment.id], data: payment },
      ], payment.paidAt);
    }
    charge({ writes: 1 });
    await setDoc(doc(this.db, 'payments', payment.id), stripUndefined(payment));
    return undefined;
  }

  async deletePayment(payment: PaymentRecord): Promise<CustomerPackage | null> {
    const db = this.db;
    return runTransaction(db, { reads: 2, writes: 1, deletes: 1 }, tx => cancelPayment(db, tx, payment));
  }

  async listExpenses(sinceDate?: string): Promise<ExpenseRecord[]> {
    const ref = collection(this.db, 'expenses');
    const q = sinceDate ? query(ref, where('date', '>=', sinceDate)) : ref;
    const snap = await this.readDocs(q);
    const list = snap.docs.map((d) => d.data() as ExpenseRecord);
    return list.sort((a, b) => b.date.localeCompare(a.date));
  }

  async saveExpense(expense: ExpenseRecord): Promise<void> {
    charge({ writes: 1 });
    await setDoc(doc(this.db, 'expenses', expense.id), stripUndefined(expense));
  }

  async deleteExpense(id: string): Promise<void> {
    charge({ deletes: 1 });
    await deleteDoc(doc(this.db, 'expenses', id));
  }

  async listAppointments(): Promise<SpaAppointment[]> {
    const snap = await this.readDocs(collection(this.db, 'appointments'));
    return snap.docs
      .map((d) => d.data() as SpaAppointment)
      .sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));
  }

  async saveAppointment(value: SpaAppointment, previous?: SpaAppointment): Promise<void> {
    const db = this.db;
    await runTransaction(db, { reads: 1, writes: 1 }, tx => writeAppointment(db, tx, value, previous));
  }

  async deleteAppointment(previous: SpaAppointment): Promise<void> {
    const db = this.db;
    const ref = doc(db, 'appointments', previous.id);
    await runTransaction(db, { reads: 1, writes: 0, deletes: 1 }, async tx => {
      assertCurrentAppointment((await tx.get(ref)).data() as SpaAppointment | undefined, previous);
      tx.delete(ref);
    });
  }

  async exportAll(): Promise<ExportDataPayload> {
    // Không trộn dữ liệu từ cache có thể thiếu ảnh hoặc lịch sử khi mất mạng.
    const source = new CloudRepository(true);
    const [
      settings,
      services,
      products,
      customers,
      packages,
      sessionLogs,
      payments,
      expenses,
      appointments,
    ] = await Promise.all([
      source.getSettings(),
      source.listServices(),
      source.listProducts(),
      source.listCustomers(),
      source.listPackages(),
      source.listSessionLogs(),
      source.listPayments(),
      source.listExpenses(),
      source.listAppointments(),
    ]);

    // Mỗi truy vấn ảnh (kể cả rỗng) tốn ít nhất một lượt đọc.
    ensureBudget({ reads: customers.length, bytes: 1 });
    const customersWithPhotos: Customer[] = [];
    for (let i = 0; i < customers.length; i += 4) {
      customersWithPhotos.push(...await Promise.all(customers.slice(i, i + 4).map(async c => ({
        ...c, skinPhotos: await source.listCustomerPhotos(c.id),
      }))));
    }

    return {
      version: 4,
      exportedAt: new Date().toISOString(),
      settings,
      services,
      products,
      customers: customersWithPhotos,
      packages,
      sessionLogs,
      payments,
      expenses,
      appointments,
    };
  }

  async importAll(payload: ExportDataPayload): Promise<void> {
    ensureBudget(importCost(payload));
    const cleanSettings: AppSettings = {
      spaName: payload.settings?.spaName || DEFAULT_SETTINGS.spaName,
      spaPhone: payload.settings?.spaPhone ?? DEFAULT_SETTINGS.spaPhone,
      spaZaloPhone: payload.settings?.spaZaloPhone ?? DEFAULT_SETTINGS.spaZaloPhone,
      spaAddress: payload.settings?.spaAddress,
      technicians: payload.settings?.technicians || [],
    };

    const sets: { ref: DocumentReference; data: Record<string, unknown> }[] = [
      { ref: doc(this.db, 'settings', 'main'), data: stripUndefined(cleanSettings) },
      {
        ref: doc(this.db, 'publicCatalog', 'contact', 'items', 'main'),
        data: publicContact(cleanSettings),
      },
    ];

    // Dịch vụ và sản phẩm được ghi cùng bản công khai qua saveService/saveProduct.
    for (const c of payload.customers ?? []) {
      const { skinPhotos, ...light } = c;
      sets.push({ ref: doc(this.db, 'customers', c.id), data: stripUndefined(light) });
      for (const photo of skinPhotos ?? []) {
        sets.push({
          ref: doc(this.db, 'customers', c.id, 'photos', photo.id),
          data: stripUndefined(photo),
        });
      }
    }
    for (const p of payload.packages ?? []) {
      sets.push({ ref: doc(this.db, 'packages', p.id), data: stripUndefined(p) });
    }
    for (const l of payload.sessionLogs ?? []) {
      sets.push({ ref: doc(this.db, 'sessionLogs', l.id), data: stripUndefined(l) });
    }
    for (const pay of payload.payments ?? []) {
      sets.push({ ref: doc(this.db, 'payments', pay.id), data: stripUndefined(pay) });
    }
    for (const exp of payload.expenses ?? []) {
      sets.push({ ref: doc(this.db, 'expenses', exp.id), data: stripUndefined(exp) });
    }
    for (const a of payload.appointments ?? []) {
      sets.push({ ref: doc(this.db, 'appointments', a.id), data: stripUndefined(a) });
    }

    charge({ writes: sets.length });
    await commitSets(this.db, sets);
    // Chỉ đồng bộ bản công khai của các mục có trong file, kể cả khi danh mục rỗng.
    for (const service of payload.services ?? []) await this.saveService(service);
    for (const product of payload.products ?? []) await this.saveProduct(product);
  }
}
