import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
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

export { hasFirebaseConfig as hasCloudConfig };

function stripUndefined<T extends object>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

const BATCH_LIMIT = 400;

async function commitDeletes(db: Firestore, refs: DocumentReference[]): Promise<void> {
  for (let i = 0; i < refs.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    for (const ref of refs.slice(i, i + BATCH_LIMIT)) {
      batch.delete(ref);
    }
    await batch.commit();
  }
}

async function commitSets(
  db: Firestore,
  items: { ref: DocumentReference; data: Record<string, unknown> }[]
): Promise<void> {
  for (let i = 0; i < items.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    for (const item of items.slice(i, i + BATCH_LIMIT)) {
      batch.set(item.ref, item.data);
    }
    await batch.commit();
  }
}

export class CloudRepository implements DataRepository {
  private get db(): Firestore {
    return getFirebaseServices().db;
  }

  async init(): Promise<void> {
    const settingsRef = doc(this.db, 'settings', 'main');
    const snap = await getDoc(settingsRef);
    if (!snap.exists()) {
      const batch = writeBatch(this.db);
      batch.set(settingsRef, stripUndefined(DEFAULT_SETTINGS));
      // Chỉ tạo dịch vụ mẫu khi chưa có dịch vụ nào — tránh ghi đè dịch vụ đã sửa
      const existingServices = await getDocs(query(collection(this.db, 'services'), limit(1)));
      if (existingServices.empty) {
        for (const srv of DEFAULT_SERVICES) {
          batch.set(doc(this.db, 'services', srv.id), stripUndefined(srv));
        }
      }
      await batch.commit();
    }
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
    await batch.commit();
  }

  async incrementPackageField(
    pkgId: string,
    field: 'usedSessions' | 'paidAmount',
    delta: number
  ): Promise<void> {
    await updateDoc(doc(this.db, 'packages', pkgId), { [field]: increment(delta) });
  }

  async getSettings(): Promise<AppSettings> {
    const snap = await getDoc(doc(this.db, 'settings', 'main'));
    if (!snap.exists()) return DEFAULT_SETTINGS;
    const raw = snap.data() as Partial<AppSettings>;
    return {
      spaName: raw.spaName || DEFAULT_SETTINGS.spaName,
      spaPhone: raw.spaPhone || DEFAULT_SETTINGS.spaPhone,
      spaZaloPhone: raw.spaZaloPhone || DEFAULT_SETTINGS.spaZaloPhone,
      spaAddress: raw.spaAddress ?? DEFAULT_SETTINGS.spaAddress,
      technicians: raw.technicians || [],
    };
  }

  async saveSettings(settings: AppSettings): Promise<void> {
    const batch = writeBatch(this.db);
    batch.set(doc(this.db, 'settings', 'main'), stripUndefined(settings));
    batch.set(
      doc(this.db, 'publicCatalog', 'contact', 'items', 'main'),
      stripUndefined({
        spaName: settings.spaName,
        spaPhone: settings.spaPhone,
        spaZaloPhone: settings.spaZaloPhone,
        spaAddress: settings.spaAddress || '',
      })
    );
    await batch.commit();
  }

  async listServices(): Promise<ServiceTemplate[]> {
    const snap = await getDocs(collection(this.db, 'services'));
    return snap.docs
      .map((d) => d.data() as ServiceTemplate)
      .sort((a, b) => (b.displayPriority || 0) - (a.displayPriority || 0));
  }

  async saveService(service: ServiceTemplate): Promise<void> {
    const {
      id,
      name,
      category,
      defaultPrice,
      defaultSessions,
      durationMinutes,
      publicDescription,
      imageUrl,
      displayPriority,
      publicOffers,
      isPublished,
    } = service;
    const batch = writeBatch(this.db);
    batch.set(doc(this.db, 'services', id), stripUndefined(service));
    const publicRef = doc(this.db, 'publicCatalog', 'services', 'items', id);
    if (isPublished) {
      batch.set(
        publicRef,
        stripUndefined({
          id,
          name,
          category,
          defaultPrice,
          defaultSessions,
          durationMinutes,
          publicDescription,
          imageUrl,
          displayPriority: displayPriority || 0,
          publicOffers,
        })
      );
    } else {
      batch.delete(publicRef);
    }
    await batch.commit();
  }

  async deleteService(id: string): Promise<void> {
    const batch = writeBatch(this.db);
    batch.delete(doc(this.db, 'services', id));
    batch.delete(doc(this.db, 'publicCatalog', 'services', 'items', id));
    await batch.commit();
  }

  async listProducts(): Promise<SpaProduct[]> {
    const snap = await getDocs(collection(this.db, 'products'));
    return snap.docs
      .map((d) => d.data() as SpaProduct)
      .sort((a, b) => (b.displayPriority || 0) - (a.displayPriority || 0));
  }

  async saveProduct(value: SpaProduct): Promise<void> {
    const {
      id,
      name,
      category,
      description,
      price,
      size,
      imageUrl,
      displayPriority,
      isPublished,
    } = value;
    const batch = writeBatch(this.db);
    batch.set(doc(this.db, 'products', id), stripUndefined(value));
    const publicRef = doc(this.db, 'publicCatalog', 'products', 'items', id);
    if (isPublished) {
      batch.set(
        publicRef,
        stripUndefined({
          id,
          name,
          category,
          description,
          price,
          size,
          imageUrl,
          displayPriority: displayPriority || 0,
        })
      );
    } else {
      batch.delete(publicRef);
    }
    await batch.commit();
  }

  async deleteProduct(id: string): Promise<void> {
    const batch = writeBatch(this.db);
    batch.delete(doc(this.db, 'products', id));
    batch.delete(doc(this.db, 'publicCatalog', 'products', 'items', id));
    await batch.commit();
  }

  async cleanupPublicCatalog(
    publishedServiceIds: string[],
    publishedProductIds: string[]
  ): Promise<number> {
    const validServices = new Set(publishedServiceIds);
    const validProducts = new Set(publishedProductIds);
    const [pubServices, pubProducts] = await Promise.all([
      getDocs(collection(this.db, 'publicCatalog', 'services', 'items')),
      getDocs(collection(this.db, 'publicCatalog', 'products', 'items')),
    ]);

    const staleRefs: DocumentReference[] = [];
    for (const d of pubServices.docs) {
      if (!validServices.has(d.id)) staleRefs.push(d.ref);
    }
    for (const d of pubProducts.docs) {
      if (!validProducts.has(d.id)) staleRefs.push(d.ref);
    }
    if (staleRefs.length > 0) {
      await commitDeletes(this.db, staleRefs);
    }
    return staleRefs.length;
  }

  async listCustomers(): Promise<Customer[]> {
    const snap = await getDocs(collection(this.db, 'customers'));
    const list = snap.docs.map((d) => d.data() as Customer);
    return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async saveCustomer(customer: Customer): Promise<void> {
    const { skinPhotos, ...lightweightCustomer } = customer;
    await setDoc(
      doc(this.db, 'customers', customer.id),
      stripUndefined(lightweightCustomer)
    );
    // Chỉ THÊM ảnh mới được truyền vào (VD: ảnh tải lúc tạo khách).
    // Tuyệt đối không xóa ảnh ở đây — xóa ảnh phải đi qua deleteCustomerPhoto.
    if (skinPhotos && skinPhotos.length > 0) {
      for (const photo of skinPhotos) {
        await setDoc(
          doc(this.db, 'customers', customer.id, 'photos', photo.id),
          stripUndefined(photo)
        );
      }
    }
  }

  async patchCustomer(id: string, fields: Partial<Customer>): Promise<void> {
    const { skinPhotos: _ignored, ...rest } = fields;
    await updateDoc(doc(this.db, 'customers', id), stripUndefined(rest) as UpdateData<DocumentData>);
  }

  async deleteCustomer(id: string): Promise<void> {
    const [photosSnap, pkgsSnap, logsSnap, paysSnap, apptSnap] = await Promise.all([
      getDocs(collection(this.db, 'customers', id, 'photos')),
      getDocs(query(collection(this.db, 'packages'), where('customerId', '==', id))),
      getDocs(query(collection(this.db, 'sessionLogs'), where('customerId', '==', id))),
      getDocs(query(collection(this.db, 'payments'), where('customerId', '==', id))),
      getDocs(query(collection(this.db, 'appointments'), where('customerId', '==', id))),
    ]);

    const refs: DocumentReference[] = [
      ...photosSnap.docs.map((d) => d.ref),
      ...pkgsSnap.docs.map((d) => d.ref),
      ...logsSnap.docs.map((d) => d.ref),
      doc(this.db, 'customers', id),
    ];
    await commitDeletes(this.db, refs);

    // Giữ phiếu thu để doanh thu các tháng trước không bị thay đổi; lịch hẹn chỉ gỡ liên kết.
    const updates = [
      ...paysSnap.docs.map((d) => ({ ref: d.ref, data: { orphaned: true } })),
      ...apptSnap.docs.map((d) => ({
        ref: d.ref,
        data: { customerId: null, packageId: null },
      })),
    ];
    for (let i = 0; i < updates.length; i += BATCH_LIMIT) {
      const batch = writeBatch(this.db);
      for (const u of updates.slice(i, i + BATCH_LIMIT)) batch.update(u.ref, u.data);
      await batch.commit();
    }
  }

  async listCustomerPhotos(customerId: string): Promise<CustomerPhoto[]> {
    const snap = await getDocs(collection(this.db, 'customers', customerId, 'photos'));
    const list = snap.docs.map((d) => d.data() as CustomerPhoto);
    return list.sort((a, b) => b.takenAt.localeCompare(a.takenAt));
  }

  async saveCustomerPhoto(customerId: string, photo: CustomerPhoto): Promise<void> {
    await setDoc(
      doc(this.db, 'customers', customerId, 'photos', photo.id),
      stripUndefined(photo)
    );
  }

  async deleteCustomerPhoto(customerId: string, photoId: string): Promise<void> {
    await deleteDoc(doc(this.db, 'customers', customerId, 'photos', photoId));
  }

  async listPackages(customerId?: string): Promise<CustomerPackage[]> {
    const ref = collection(this.db, 'packages');
    const q = customerId ? query(ref, where('customerId', '==', customerId)) : ref;
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CustomerPackage);
  }

  async savePackage(pkg: CustomerPackage): Promise<void> {
    await setDoc(doc(this.db, 'packages', pkg.id), stripUndefined(pkg));
  }

  async deletePackage(id: string): Promise<void> {
    const [logsSnap, paysSnap] = await Promise.all([
      getDocs(query(collection(this.db, 'sessionLogs'), where('packageId', '==', id))),
      getDocs(query(collection(this.db, 'payments'), where('packageId', '==', id))),
    ]);
    await commitDeletes(this.db, [
      ...logsSnap.docs.map((d) => d.ref),
      doc(this.db, 'packages', id),
    ]);
    // Giữ phiếu thu của gói đã xóa để doanh thu cũ không thay đổi
    for (let i = 0; i < paysSnap.docs.length; i += BATCH_LIMIT) {
      const batch = writeBatch(this.db);
      for (const d of paysSnap.docs.slice(i, i + BATCH_LIMIT)) {
        batch.update(d.ref, { orphaned: true });
      }
      await batch.commit();
    }
  }

  async countSessionLogs(packageId: string): Promise<SessionLog[]> {
    const snap = await getDocs(
      query(collection(this.db, 'sessionLogs'), where('packageId', '==', packageId))
    );
    return snap.docs.map((d) => d.data() as SessionLog);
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
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => d.data() as SessionLog);
    return list.sort((a, b) => {
      const cmp = b.date.localeCompare(a.date);
      return cmp !== 0 ? cmp : b.createdAt.localeCompare(a.createdAt);
    });
  }

  async saveSessionLog(log: SessionLog): Promise<void> {
    await setDoc(doc(this.db, 'sessionLogs', log.id), stripUndefined(log));
  }

  async deleteSessionLog(id: string): Promise<void> {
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
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => d.data() as PaymentRecord);
    return list.sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  }

  async savePayment(payment: PaymentRecord): Promise<void> {
    await setDoc(doc(this.db, 'payments', payment.id), stripUndefined(payment));
  }

  async deletePayment(id: string): Promise<void> {
    await deleteDoc(doc(this.db, 'payments', id));
  }

  async listExpenses(sinceDate?: string): Promise<ExpenseRecord[]> {
    const ref = collection(this.db, 'expenses');
    const q = sinceDate ? query(ref, where('date', '>=', sinceDate)) : ref;
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => d.data() as ExpenseRecord);
    return list.sort((a, b) => b.date.localeCompare(a.date));
  }

  async saveExpense(expense: ExpenseRecord): Promise<void> {
    await setDoc(doc(this.db, 'expenses', expense.id), stripUndefined(expense));
  }

  async deleteExpense(id: string): Promise<void> {
    await deleteDoc(doc(this.db, 'expenses', id));
  }

  async listAppointments(): Promise<SpaAppointment[]> {
    const snap = await getDocs(collection(this.db, 'appointments'));
    return snap.docs
      .map((d) => d.data() as SpaAppointment)
      .sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));
  }

  async saveAppointment(value: SpaAppointment): Promise<void> {
    await setDoc(doc(this.db, 'appointments', value.id), stripUndefined(value));
  }

  async deleteAppointment(id: string): Promise<void> {
    await deleteDoc(doc(this.db, 'appointments', id));
  }

  async exportAll(): Promise<ExportDataPayload> {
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
      this.getSettings(),
      this.listServices(),
      this.listProducts(),
      this.listCustomers(),
      this.listPackages(),
      this.listSessionLogs(),
      this.listPayments(),
      this.listExpenses(),
      this.listAppointments(),
    ]);

    const customersWithPhotos = await Promise.all(
      customers.map(async (c) => ({
        ...c,
        skinPhotos: await this.listCustomerPhotos(c.id),
      }))
    );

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
    const cleanSettings: AppSettings = {
      spaName: payload.settings?.spaName || DEFAULT_SETTINGS.spaName,
      spaPhone: payload.settings?.spaPhone || DEFAULT_SETTINGS.spaPhone,
      spaZaloPhone: payload.settings?.spaZaloPhone || DEFAULT_SETTINGS.spaZaloPhone,
      spaAddress: payload.settings?.spaAddress,
      technicians: payload.settings?.technicians || [],
    };

    const sets: { ref: DocumentReference; data: Record<string, unknown> }[] = [
      { ref: doc(this.db, 'settings', 'main'), data: stripUndefined(cleanSettings) },
      {
        ref: doc(this.db, 'publicCatalog', 'contact', 'items', 'main'),
        data: stripUndefined({
          spaName: cleanSettings.spaName,
          spaPhone: cleanSettings.spaPhone,
          spaZaloPhone: cleanSettings.spaZaloPhone,
          spaAddress: cleanSettings.spaAddress || '',
        }),
      },
    ];

    for (const s of payload.services ?? []) {
      sets.push({ ref: doc(this.db, 'services', s.id), data: stripUndefined(s) });
    }
    for (const p of payload.products ?? []) {
      sets.push({ ref: doc(this.db, 'products', p.id), data: stripUndefined(p) });
    }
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

    await commitSets(this.db, sets);
  }
}
