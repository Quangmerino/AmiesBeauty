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
  type DocumentReference,
  type Firestore,
} from 'firebase/firestore';
import type {
  AppSettings,
  Booking,
  Customer,
  CustomerPackage,
  CustomerPhoto,
  ExpenseRecord,
  ExportDataPayload,
  PaymentRecord,
  ServiceTemplate,
  SessionLog,
  SlotOverride,
  SpaAppointment,
  SpaProduct,
} from '../../types/models';
import { getFirebaseServices, hasFirebaseConfig } from '../firebase/config';
import { DEFAULT_SERVICES, DEFAULT_SETTINGS } from './localRepository';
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
    const { id, name, category, defaultPrice, defaultSessions, durationMinutes, publicDescription, imageUrl, displayPriority, publicOffers, isPublished } = service;
    const ref = doc(this.db, 'publicCatalog', 'services', 'items', id);
    if (isPublished) await setDoc(ref, stripUndefined({ id, name, category, defaultPrice, defaultSessions, durationMinutes, publicDescription, imageUrl, displayPriority, publicOffers }));
    else await deleteDoc(ref);
  }

  async deleteService(id: string): Promise<void> {
    await deleteDoc(doc(this.db, 'services', id));
    await deleteDoc(doc(this.db, 'publicCatalog', 'services', 'items', id));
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
    if (skinPhotos !== undefined) {
      const existingSnap = await getDocs(collection(this.db, 'customers', customer.id, 'photos'));
      const incomingIds = new Set(skinPhotos.map((p) => p.id));
      const toDelete = existingSnap.docs
        .filter((d) => !incomingIds.has(d.id))
        .map((d) => d.ref);
      if (toDelete.length > 0) {
        await commitDeletes(this.db, toDelete);
      }
      if (skinPhotos.length > 0) {
        await commitSets(
          this.db,
          skinPhotos.map((photo) => ({
            ref: doc(this.db, 'customers', customer.id, 'photos', photo.id),
            data: stripUndefined(photo),
          }))
        );
      }
    }
  }

  async deleteCustomer(id: string): Promise<void> {
    const [photosSnap, pkgsSnap, logsSnap, paysSnap] = await Promise.all([
      getDocs(collection(this.db, 'customers', id, 'photos')),
      getDocs(query(collection(this.db, 'packages'), where('customerId', '==', id))),
      getDocs(query(collection(this.db, 'sessionLogs'), where('customerId', '==', id))),
      getDocs(query(collection(this.db, 'payments'), where('customerId', '==', id))),
    ]);

    const refs: DocumentReference[] = [
      ...photosSnap.docs.map((d) => d.ref),
      ...pkgsSnap.docs.map((d) => d.ref),
      ...logsSnap.docs.map((d) => d.ref),
      ...paysSnap.docs.map((d) => d.ref),
      doc(this.db, 'customers', id),
    ];

    await commitDeletes(this.db, refs);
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
    const refs: DocumentReference[] = [
      ...logsSnap.docs.map((d) => d.ref),
      ...paysSnap.docs.map((d) => d.ref),
      doc(this.db, 'packages', id),
    ];
    await commitDeletes(this.db, refs);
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

  async deleteSessionLog(id: string): Promise<void> {
    await deleteDoc(doc(this.db, 'sessionLogs', id));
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

  async deletePayment(id: string): Promise<void> {
    await deleteDoc(doc(this.db, 'payments', id));
  }

  async listExpenses(): Promise<ExpenseRecord[]> {
    const snap = await getDocs(collection(this.db, 'expenses'));
    const list = snap.docs.map((d) => d.data() as ExpenseRecord);
    return list.sort((a, b) => b.date.localeCompare(a.date));
  }

  async saveExpense(expense: ExpenseRecord): Promise<void> {
    await setDoc(doc(this.db, 'expenses', expense.id), stripUndefined(expense));
  }

  async deleteExpense(id: string): Promise<void> {
    await deleteDoc(doc(this.db, 'expenses', id));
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

  async listAppointments(): Promise<SpaAppointment[]> {
    const snap = await getDocs(collection(this.db, 'appointments'));
    return snap.docs.map((d) => d.data() as SpaAppointment).sort((a,b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));
  }
  async saveAppointment(value: SpaAppointment): Promise<void> { await setDoc(doc(this.db, 'appointments', value.id), stripUndefined(value)); }
  async deleteAppointment(id: string): Promise<void> { await deleteDoc(doc(this.db, 'appointments', id)); }
  async listProducts(): Promise<SpaProduct[]> { const snap = await getDocs(collection(this.db, 'products')); return snap.docs.map((d) => d.data() as SpaProduct); }
  async saveProduct(value: SpaProduct): Promise<void> {
    await setDoc(doc(this.db, 'products', value.id), stripUndefined(value));
    const { id, name, category, description, price, size, imageUrl, displayPriority, isPublished } = value;
    const ref = doc(this.db, 'publicCatalog', 'products', 'items', id);
    if (isPublished) await setDoc(ref, stripUndefined({ id, name, category, description, price, size, imageUrl, displayPriority }));
    else await deleteDoc(ref);
  }
  async deleteProduct(id: string): Promise<void> { await deleteDoc(doc(this.db, 'products', id)); await deleteDoc(doc(this.db, 'publicCatalog', 'products', 'items', id)); }

  async exportAll(): Promise<ExportDataPayload> {
    const [
      settings,
      services,
      customers,
      packages,
      sessionLogs,
      payments,
      expenses,
      bookings,
      slotOverrides,
      appointments,
      products,
    ] = await Promise.all([
      this.getSettings(),
      this.listServices(),
      this.listCustomers(),
      this.listPackages(),
      this.listSessionLogs(),
      this.listPayments(),
      this.listExpenses(),
      this.listBookings(),
      this.listSlotOverrides(),
      this.listAppointments(),
      this.listProducts(),
    ]);

    const customersWithPhotos = await Promise.all(
      customers.map(async (c) => ({
        ...c,
        skinPhotos: await this.listCustomerPhotos(c.id),
      }))
    );

    return {
      version: 3,
      exportedAt: new Date().toISOString(),
      settings,
      services,
      customers: customersWithPhotos,
      packages,
      sessionLogs,
      payments,
      expenses,
      bookings,
      slotOverrides,
      appointments,
      products,
    };
  }

  async importAll(payload: ExportDataPayload): Promise<void> {
    const sets: { ref: DocumentReference; data: Record<string, unknown> }[] = [
      {
        ref: doc(this.db, 'settings', 'main'),
        data: stripUndefined({ ...DEFAULT_SETTINGS, ...payload.settings }),
      },
    ];

    for (const s of payload.services ?? []) {
      sets.push({ ref: doc(this.db, 'services', s.id), data: stripUndefined(s) });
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
    for (const b of payload.bookings ?? []) {
      sets.push({ ref: doc(this.db, 'bookings', b.id), data: stripUndefined(b) });
    }
    for (const o of payload.slotOverrides ?? []) {
      sets.push({ ref: doc(this.db, 'slotOverrides', o.id), data: stripUndefined(o) });
    }
    for (const a of payload.appointments ?? []) sets.push({ ref: doc(this.db, 'appointments', a.id), data: stripUndefined(a) });
    for (const p of payload.products ?? []) sets.push({ ref: doc(this.db, 'products', p.id), data: stripUndefined(p) });

    await commitSets(this.db, sets);
  }
}
