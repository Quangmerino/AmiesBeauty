import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import type {
  AppSettings,
  Booking,
  Customer,
  CustomerPackage,
  CustomerPhoto,
  ExportDataPayload,
  PaymentRecord,
  ServiceTemplate,
  SessionLog,
  SlotOverride,
} from '../../types/models';
import { getFirebaseServices, hasFirebaseConfig } from '../firebase/config';
import { DEFAULT_SETTINGS } from './localRepository';
import type { DataRepository } from './types';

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

const DEFAULT_SERVICES: ServiceTemplate[] = [
  {
    id: 'srv_triet_nach',
    name: 'Triệt lông nách Diode Laser',
    category: 'hair_removal',
    defaultCycleDays: 25,
    defaultSessions: 10,
    defaultPrice: 1500000,
    durationMinutes: 30,
  },
  {
    id: 'srv_triet_chan',
    name: 'Triệt lông tay/chân Diode Laser',
    category: 'hair_removal',
    defaultCycleDays: 30,
    defaultSessions: 10,
    defaultPrice: 3800000,
    durationMinutes: 60,
  },
  {
    id: 'srv_skincare_phuchoi',
    name: 'Chăm sóc da chuyên sâu Phục hồi',
    category: 'skincare',
    defaultCycleDays: 14,
    defaultSessions: 6,
    defaultPrice: 2400000,
    durationMinutes: 60,
  },
  {
    id: 'srv_tri_mun',
    name: 'Điều trị mụn chuẩn Y khoa',
    category: 'acne_treatment',
    defaultCycleDays: 7,
    defaultSessions: 8,
    defaultPrice: 3200000,
    durationMinutes: 75,
  },
  {
    id: 'srv_filler',
    name: 'Tiêm Filler (Môi / Má / Cằm / Rãnh cười)',
    category: 'filler_botox',
    defaultCycleDays: 180,
    defaultSessions: 1,
    defaultPrice: 4500000,
    durationMinutes: 45,
  },
  {
    id: 'srv_botox',
    name: 'Tiêm Botox (Xóa nhăn / Gọn hàm)',
    category: 'filler_botox',
    defaultCycleDays: 120,
    defaultSessions: 1,
    defaultPrice: 3500000,
    durationMinutes: 30,
  },
  {
    id: 'srv_nail_gel',
    name: 'Làm móng Gel Design Hàn Quốc',
    category: 'nail',
    defaultCycleDays: 21,
    defaultSessions: 1,
    defaultPrice: 350000,
    durationMinutes: 60,
  },
  {
    id: 'srv_noi_mi',
    name: 'Nối mi Classic / Volume tự nhiên',
    category: 'lash',
    defaultCycleDays: 21,
    defaultSessions: 1,
    defaultPrice: 400000,
    durationMinutes: 60,
  },
];

export class CloudRepository implements DataRepository {
  mode: 'cloud' = 'cloud';

  private get db(): Firestore {
    return getFirebaseServices().db;
  }

  async init(): Promise<void> {
    const settingsRef = doc(this.db, 'settings', 'main');
    const snap = await getDoc(settingsRef);
    if (!snap.exists()) {
      const batch = writeBatch(this.db);
      batch.set(settingsRef, stripUndefined(DEFAULT_SETTINGS));
      for (const srv of DEFAULT_SERVICES) {
        batch.set(doc(this.db, 'services', srv.id), stripUndefined(srv));
      }
      await batch.commit();
    }
  }

  async getSettings(): Promise<AppSettings> {
    const snap = await getDoc(doc(this.db, 'settings', 'main'));
    if (!snap.exists()) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...(snap.data() as Partial<AppSettings>) };
  }

  async saveSettings(settings: AppSettings): Promise<void> {
    await setDoc(doc(this.db, 'settings', 'main'), stripUndefined(settings));
  }

  async listServices(): Promise<ServiceTemplate[]> {
    const snap = await getDocs(collection(this.db, 'services'));
    return snap.docs.map((d) => d.data() as ServiceTemplate);
  }

  async saveService(service: ServiceTemplate): Promise<void> {
    await setDoc(doc(this.db, 'services', service.id), stripUndefined(service));
  }

  async deleteService(id: string): Promise<void> {
    await deleteDoc(doc(this.db, 'services', id));
  }

  async listCustomers(): Promise<Customer[]> {
    const snap = await getDocs(collection(this.db, 'customers'));
    const list = snap.docs.map((d) => d.data() as Customer);
    return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async getCustomer(id: string): Promise<Customer | undefined> {
    const snap = await getDoc(doc(this.db, 'customers', id));
    return snap.exists() ? (snap.data() as Customer) : undefined;
  }

  async saveCustomer(customer: Customer): Promise<void> {
    const { skinPhotos, ...lightweightCustomer } = customer;
    await setDoc(
      doc(this.db, 'customers', customer.id),
      stripUndefined(lightweightCustomer)
    );
    if (skinPhotos && skinPhotos.length > 0) {
      const batch = writeBatch(this.db);
      for (const photo of skinPhotos) {
        batch.set(
          doc(this.db, 'customers', customer.id, 'photos', photo.id),
          stripUndefined(photo)
        );
      }
      await batch.commit();
    }
  }

  async deleteCustomer(id: string): Promise<void> {
    const photosSnap = await getDocs(collection(this.db, 'customers', id, 'photos'));
    const batch = writeBatch(this.db);
    for (const p of photosSnap.docs) {
      batch.delete(p.ref);
    }
    batch.delete(doc(this.db, 'customers', id));
    await batch.commit();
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
    await deleteDoc(doc(this.db, 'packages', id));
  }

  async listSessionLogs(customerId?: string, packageId?: string): Promise<SessionLog[]> {
    const ref = collection(this.db, 'sessionLogs');
    const q = packageId
      ? query(ref, where('packageId', '==', packageId))
      : customerId
        ? query(ref, where('customerId', '==', customerId))
        : ref;
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => d.data() as SessionLog);
    return list.sort((a, b) => b.date.localeCompare(a.date));
  }

  async saveSessionLog(log: SessionLog): Promise<void> {
    await setDoc(doc(this.db, 'sessionLogs', log.id), stripUndefined(log));
  }

  async listPayments(customerId?: string, packageId?: string): Promise<PaymentRecord[]> {
    const ref = collection(this.db, 'payments');
    const q = packageId
      ? query(ref, where('packageId', '==', packageId))
      : customerId
        ? query(ref, where('customerId', '==', customerId))
        : ref;
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => d.data() as PaymentRecord);
    return list.sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  }

  async savePayment(payment: PaymentRecord): Promise<void> {
    await setDoc(doc(this.db, 'payments', payment.id), stripUndefined(payment));
  }

  async listBookings(date?: string): Promise<Booking[]> {
    const ref = collection(this.db, 'bookings');
    const q = date ? query(ref, where('date', '==', date)) : ref;
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => d.data() as Booking);
    return list.sort((a, b) => {
      const dateCmp = a.date.localeCompare(b.date);
      return dateCmp !== 0 ? dateCmp : a.timeSlot.localeCompare(b.timeSlot);
    });
  }

  async saveBooking(booking: Booking): Promise<void> {
    await setDoc(doc(this.db, 'bookings', booking.id), stripUndefined(booking));
  }

  async deleteBooking(id: string): Promise<void> {
    await deleteDoc(doc(this.db, 'bookings', id));
  }

  async listSlotOverrides(date?: string): Promise<SlotOverride[]> {
    const ref = collection(this.db, 'slotOverrides');
    const q = date ? query(ref, where('date', '==', date)) : ref;
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as SlotOverride);
  }

  async saveSlotOverride(override: SlotOverride): Promise<void> {
    await setDoc(doc(this.db, 'slotOverrides', override.id), stripUndefined(override));
  }

  async exportAll(): Promise<ExportDataPayload> {
    const [
      settings,
      services,
      customers,
      packages,
      sessionLogs,
      payments,
      bookings,
      slotOverrides,
    ] = await Promise.all([
      this.getSettings(),
      this.listServices(),
      this.listCustomers(),
      this.listPackages(),
      this.listSessionLogs(),
      this.listPayments(),
      this.listBookings(),
      this.listSlotOverrides(),
    ]);

    const customersWithPhotos = await Promise.all(
      customers.map(async (c) => ({
        ...c,
        skinPhotos: await this.listCustomerPhotos(c.id),
      }))
    );

    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      settings,
      services,
      customers: customersWithPhotos,
      packages,
      sessionLogs,
      payments,
      bookings,
      slotOverrides,
    };
  }

  async importAll(payload: ExportDataPayload): Promise<void> {
    await this.saveSettings(payload.settings);
    for (const s of payload.services ?? []) await this.saveService(s);
    for (const c of payload.customers ?? []) await this.saveCustomer(c);
    for (const p of payload.packages ?? []) await this.savePackage(p);
    for (const l of payload.sessionLogs ?? []) await this.saveSessionLog(l);
    for (const pay of payload.payments ?? []) await this.savePayment(pay);
    for (const b of payload.bookings ?? []) await this.saveBooking(b);
    for (const o of payload.slotOverrides ?? []) await this.saveSlotOverride(o);
  }
}
