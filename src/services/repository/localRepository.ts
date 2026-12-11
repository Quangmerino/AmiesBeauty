import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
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
import type { DataRepository } from './types';

interface AmiesDB extends DBSchema {
  settings: { key: string; value: AppSettings & { id: string } };
  services: { key: string; value: ServiceTemplate };
  customers: { key: string; value: Customer };
  packages: { key: string; value: CustomerPackage; indexes: { by_customer: string } };
  sessionLogs: { key: string; value: SessionLog; indexes: { by_customer: string; by_package: string } };
  payments: { key: string; value: PaymentRecord; indexes: { by_customer: string; by_package: string } };
  expenses: { key: string; value: ExpenseRecord; indexes: { by_date: string } };
  bookings: { key: string; value: Booking; indexes: { by_date: string } };
  slotOverrides: { key: string; value: SlotOverride; indexes: { by_date: string } };
  appointments: { key: string; value: SpaAppointment; indexes: { by_date: string } };
  products: { key: string; value: SpaProduct };
}

const DB_NAME = 'amies_spa_db';
const DB_VERSION = 4;

export const DEFAULT_SETTINGS: AppSettings = {
  spaName: 'Amies Spa & Beauty',
  spaPhone: '0909123456',
  spaZaloPhone: '0909123456',
  spaAddress: '128 Nguyễn Trãi, Quận 1, TP.HCM',
  defaultTimeSlots: ['09:00', '10:30', '13:30', '15:00', '17:00', '18:30'],
  defaultSlotCapacity: 2,
  holdSlotOnPending: false,
  technicians: [],
};

export const DEFAULT_SERVICES: ServiceTemplate[] = [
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

export class LocalRepository implements DataRepository {
  mode: 'local' = 'local';
  private dbPromise: Promise<IDBPDatabase<AmiesDB>> | null = null;

  private getDB(): Promise<IDBPDatabase<AmiesDB>> {
    if (!this.dbPromise) {
      this.dbPromise = openDB<AmiesDB>(DB_NAME, DB_VERSION, {
        upgrade(db, oldVersion, _newVersion, tx) {
          if (!db.objectStoreNames.contains('settings')) {
            db.createObjectStore('settings', { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('services')) {
            db.createObjectStore('services', { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('customers')) {
            db.createObjectStore('customers', { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('packages')) {
            const pkgStore = db.createObjectStore('packages', { keyPath: 'id' });
            pkgStore.createIndex('by_customer', 'customerId');
          }
          if (!db.objectStoreNames.contains('sessionLogs')) {
            const logStore = db.createObjectStore('sessionLogs', { keyPath: 'id' });
            logStore.createIndex('by_customer', 'customerId');
            logStore.createIndex('by_package', 'packageId');
          }
          if (!db.objectStoreNames.contains('payments')) {
            const payStore = db.createObjectStore('payments', { keyPath: 'id' });
            payStore.createIndex('by_customer', 'customerId');
            payStore.createIndex('by_package', 'packageId');
          }
          if (!db.objectStoreNames.contains('expenses')) {
            const expStore = db.createObjectStore('expenses', { keyPath: 'id' });
            expStore.createIndex('by_date', 'date');
          }
          if (!db.objectStoreNames.contains('bookings')) {
            const bStore = db.createObjectStore('bookings', { keyPath: 'id' });
            bStore.createIndex('by_date', 'date');
          }
          if (!db.objectStoreNames.contains('slotOverrides')) {
            const sStore = db.createObjectStore('slotOverrides', { keyPath: 'id' });
            sStore.createIndex('by_date', 'date');
          }
          if (!db.objectStoreNames.contains('appointments')) {
            const aStore = db.createObjectStore('appointments', { keyPath: 'id' });
            aStore.createIndex('by_date', 'date');
          }
          if (!db.objectStoreNames.contains('products')) db.createObjectStore('products', { keyPath: 'id' });

          // Clear legacy sample data from v1
          if (oldVersion > 0 && oldVersion < 2) {
            tx.objectStore('customers').clear();
            tx.objectStore('packages').clear();
            tx.objectStore('sessionLogs').clear();
            tx.objectStore('payments').clear();
            tx.objectStore('bookings').clear();
            tx.objectStore('slotOverrides').clear();
          }
        },
      });
    }
    return this.dbPromise;
  }

  async init(): Promise<void> {
    const db = await this.getDB();
    const existingSettings = await db.get('settings', 'main');
    if (!existingSettings) {
      await db.put('settings', { ...DEFAULT_SETTINGS, id: 'main' });
    }
    const existingServices = await db.count('services');
    if (existingServices === 0) {
      const tx = db.transaction('services', 'readwrite');
      for (const s of DEFAULT_SERVICES) {
        await tx.store.put(s);
      }
      await tx.done;
    }
  }

  async getSettings(): Promise<AppSettings> {
    const db = await this.getDB();
    const record = await db.get('settings', 'main');
    if (!record) return DEFAULT_SETTINGS;
    const { id: _id, ...settings } = record;
    return { ...DEFAULT_SETTINGS, ...settings };
  }

  async saveSettings(settings: AppSettings): Promise<void> {
    const db = await this.getDB();
    await db.put('settings', { ...settings, id: 'main' });
  }

  async listServices(): Promise<ServiceTemplate[]> {
    const db = await this.getDB();
    return db.getAll('services');
  }

  async saveService(service: ServiceTemplate): Promise<void> {
    const db = await this.getDB();
    await db.put('services', service);
  }

  async deleteService(id: string): Promise<void> {
    const db = await this.getDB();
    await db.delete('services', id);
  }

  async listCustomers(): Promise<Customer[]> {
    const db = await this.getDB();
    const all = await db.getAll('customers');
    return all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async getCustomer(id: string): Promise<Customer | undefined> {
    const db = await this.getDB();
    return db.get('customers', id);
  }

  async saveCustomer(customer: Customer): Promise<void> {
    const db = await this.getDB();
    await db.put('customers', customer);
  }

  async deleteCustomer(id: string): Promise<void> {
    const db = await this.getDB();
    const tx = db.transaction(
      ['customers', 'packages', 'sessionLogs', 'payments'],
      'readwrite'
    );
    await tx.objectStore('customers').delete(id);

    const pkgs = await tx.objectStore('packages').index('by_customer').getAllKeys(id);
    for (const k of pkgs) await tx.objectStore('packages').delete(k);

    const logs = await tx.objectStore('sessionLogs').index('by_customer').getAllKeys(id);
    for (const k of logs) await tx.objectStore('sessionLogs').delete(k);

    const pays = await tx.objectStore('payments').index('by_customer').getAllKeys(id);
    for (const k of pays) await tx.objectStore('payments').delete(k);

    await tx.done;
  }

  async listCustomerPhotos(customerId: string): Promise<CustomerPhoto[]> {
    const c = await this.getCustomer(customerId);
    return (c?.skinPhotos || []).slice().sort((a, b) => b.takenAt.localeCompare(a.takenAt));
  }

  async saveCustomerPhoto(customerId: string, photo: CustomerPhoto): Promise<void> {
    const c = await this.getCustomer(customerId);
    if (!c) return;
    const photos = [...(c.skinPhotos || []).filter((p) => p.id !== photo.id), photo];
    await this.saveCustomer({ ...c, skinPhotos: photos, updatedAt: new Date().toISOString() });
  }

  async deleteCustomerPhoto(customerId: string, photoId: string): Promise<void> {
    const c = await this.getCustomer(customerId);
    if (!c) return;
    const photos = (c.skinPhotos || []).filter((p) => p.id !== photoId);
    await this.saveCustomer({ ...c, skinPhotos: photos, updatedAt: new Date().toISOString() });
  }

  async listPackages(customerId?: string): Promise<CustomerPackage[]> {
    const db = await this.getDB();
    if (customerId) {
      return db.getAllFromIndex('packages', 'by_customer', customerId);
    }
    return db.getAll('packages');
  }

  async savePackage(pkg: CustomerPackage): Promise<void> {
    const db = await this.getDB();
    await db.put('packages', pkg);
  }

  async deletePackage(id: string): Promise<void> {
    const db = await this.getDB();
    const tx = db.transaction(['packages', 'sessionLogs', 'payments'], 'readwrite');
    await tx.objectStore('packages').delete(id);

    const logs = await tx.objectStore('sessionLogs').index('by_package').getAllKeys(id);
    for (const k of logs) await tx.objectStore('sessionLogs').delete(k);

    const pays = await tx.objectStore('payments').index('by_package').getAllKeys(id);
    for (const k of pays) await tx.objectStore('payments').delete(k);

    await tx.done;
  }

  async listSessionLogs(customerId?: string, packageId?: string): Promise<SessionLog[]> {
    const db = await this.getDB();
    let logs: SessionLog[];
    if (packageId) {
      logs = await db.getAllFromIndex('sessionLogs', 'by_package', packageId);
    } else if (customerId) {
      logs = await db.getAllFromIndex('sessionLogs', 'by_customer', customerId);
    } else {
      logs = await db.getAll('sessionLogs');
    }
    return logs.sort((a, b) => b.date.localeCompare(a.date));
  }

  async saveSessionLog(log: SessionLog): Promise<void> {
    const db = await this.getDB();
    await db.put('sessionLogs', log);
  }

  async deleteSessionLog(id: string): Promise<void> {
    const db = await this.getDB();
    await db.delete('sessionLogs', id);
  }

  async listPayments(customerId?: string, packageId?: string): Promise<PaymentRecord[]> {
    const db = await this.getDB();
    let list: PaymentRecord[];
    if (packageId) {
      list = await db.getAllFromIndex('payments', 'by_package', packageId);
    } else if (customerId) {
      list = await db.getAllFromIndex('payments', 'by_customer', customerId);
    } else {
      list = await db.getAll('payments');
    }
    return list.sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  }

  async savePayment(payment: PaymentRecord): Promise<void> {
    const db = await this.getDB();
    await db.put('payments', payment);
  }

  async deletePayment(id: string): Promise<void> {
    const db = await this.getDB();
    await db.delete('payments', id);
  }

  async listExpenses(): Promise<ExpenseRecord[]> {
    const db = await this.getDB();
    const list = await db.getAll('expenses');
    return list.sort((a, b) => b.date.localeCompare(a.date));
  }

  async saveExpense(expense: ExpenseRecord): Promise<void> {
    const db = await this.getDB();
    await db.put('expenses', expense);
  }

  async deleteExpense(id: string): Promise<void> {
    const db = await this.getDB();
    await db.delete('expenses', id);
  }

  async listBookings(date?: string): Promise<Booking[]> {
    const db = await this.getDB();
    const list = date
      ? await db.getAllFromIndex('bookings', 'by_date', date)
      : await db.getAll('bookings');
    return list.sort((a, b) => {
      const dateCmp = a.date.localeCompare(b.date);
      if (dateCmp !== 0) return dateCmp;
      return a.timeSlot.localeCompare(b.timeSlot);
    });
  }

  async saveBooking(booking: Booking): Promise<void> {
    const db = await this.getDB();
    await db.put('bookings', booking);
  }

  async deleteBooking(id: string): Promise<void> {
    const db = await this.getDB();
    await db.delete('bookings', id);
  }

  async listSlotOverrides(date?: string): Promise<SlotOverride[]> {
    const db = await this.getDB();
    if (date) {
      return db.getAllFromIndex('slotOverrides', 'by_date', date);
    }
    return db.getAll('slotOverrides');
  }

  async saveSlotOverride(override: SlotOverride): Promise<void> {
    const db = await this.getDB();
    await db.put('slotOverrides', override);
  }

  async listAppointments(): Promise<SpaAppointment[]> {
    const list = await (await this.getDB()).getAll('appointments');
    return list.sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));
  }
  async saveAppointment(value: SpaAppointment): Promise<void> { await (await this.getDB()).put('appointments', value); }
  async deleteAppointment(id: string): Promise<void> { await (await this.getDB()).delete('appointments', id); }
  async listProducts(): Promise<SpaProduct[]> { return (await this.getDB()).getAll('products'); }
  async saveProduct(value: SpaProduct): Promise<void> { await (await this.getDB()).put('products', value); }
  async deleteProduct(id: string): Promise<void> { await (await this.getDB()).delete('products', id); }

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

    return {
      version: 3,
      exportedAt: new Date().toISOString(),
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
    };
  }

  async importAll(payload: ExportDataPayload): Promise<void> {
    const db = await this.getDB();
    const stores = [
      'settings',
      'services',
      'customers',
      'packages',
      'sessionLogs',
      'payments',
      'expenses',
      'bookings',
      'slotOverrides',
      'appointments',
      'products',
    ] as const;
    const tx = db.transaction([...stores], 'readwrite');
    for (const s of stores) {
      await tx.objectStore(s).clear();
    }
    await tx.objectStore('settings').put({ ...DEFAULT_SETTINGS, ...payload.settings, id: 'main' });
    for (const s of payload.services ?? []) await tx.objectStore('services').put(s);
    for (const c of payload.customers ?? []) await tx.objectStore('customers').put(c);
    for (const p of payload.packages ?? []) await tx.objectStore('packages').put(p);
    for (const l of payload.sessionLogs ?? []) await tx.objectStore('sessionLogs').put(l);
    for (const pay of payload.payments ?? []) await tx.objectStore('payments').put(pay);
    for (const exp of payload.expenses ?? []) await tx.objectStore('expenses').put(exp);
    for (const b of payload.bookings ?? []) await tx.objectStore('bookings').put(b);
    for (const o of payload.slotOverrides ?? []) await tx.objectStore('slotOverrides').put(o);
    for (const a of payload.appointments ?? []) await tx.objectStore('appointments').put(a);
    for (const p of payload.products ?? []) await tx.objectStore('products').put(p);
    await tx.done;
  }
}
