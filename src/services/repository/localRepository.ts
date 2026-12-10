import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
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
import type { DataRepository } from './types';
import { addDaysISO, todayISO } from '../../utils/format';

interface AmiesDB extends DBSchema {
  settings: { key: string; value: AppSettings & { id: string } };
  services: { key: string; value: ServiceTemplate };
  customers: { key: string; value: Customer };
  packages: { key: string; value: CustomerPackage; indexes: { by_customer: string } };
  sessionLogs: { key: string; value: SessionLog; indexes: { by_customer: string; by_package: string } };
  payments: { key: string; value: PaymentRecord; indexes: { by_customer: string; by_package: string } };
  bookings: { key: string; value: Booking; indexes: { by_date: string } };
  slotOverrides: { key: string; value: SlotOverride; indexes: { by_date: string } };
}

const DB_NAME = 'amies_spa_db';
const DB_VERSION = 1;

export const DEFAULT_SETTINGS: AppSettings = {
  spaName: 'Amies Spa & Beauty',
  spaPhone: '0909123456',
  spaZaloPhone: '0909123456',
  spaAddress: '128 Nguyễn Trãi, Quận 1, TP.HCM',
  defaultTimeSlots: ['09:00', '10:30', '13:30', '15:00', '17:00', '18:30'],
  defaultSlotCapacity: 2,
  holdSlotOnPending: false,
  adminPinHash: '1234',
};

export class LocalRepository implements DataRepository {
  mode: 'local' = 'local';
  private dbPromise: Promise<IDBPDatabase<AmiesDB>> | null = null;

  private getDB(): Promise<IDBPDatabase<AmiesDB>> {
    if (!this.dbPromise) {
      this.dbPromise = openDB<AmiesDB>(DB_NAME, DB_VERSION, {
        upgrade(db) {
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
          if (!db.objectStoreNames.contains('bookings')) {
            const bStore = db.createObjectStore('bookings', { keyPath: 'id' });
            bStore.createIndex('by_date', 'date');
          }
          if (!db.objectStoreNames.contains('slotOverrides')) {
            const sStore = db.createObjectStore('slotOverrides', { keyPath: 'id' });
            sStore.createIndex('by_date', 'date');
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
    const existingCustomers = await db.count('customers');
    const existingServices = await db.count('services');
    if (existingCustomers === 0 && existingServices === 0) {
      await this.seedInitialData(db);
    } else {
      await this.ensureFillerBotoxTemplates(db);
    }
  }

  private async ensureFillerBotoxTemplates(db: IDBPDatabase<AmiesDB>): Promise<void> {
    const filler = await db.get('services', 'srv_filler');
    const botox = await db.get('services', 'srv_botox');
    if (!filler) {
      await db.put('services', {
        id: 'srv_filler',
        name: 'Tiêm Filler (Môi / Má / Cằm / Rãnh cười)',
        category: 'filler_botox',
        defaultCycleDays: 180,
        defaultSessions: 1,
        defaultPrice: 4500000,
        durationMinutes: 45,
      });
    }
    if (!botox) {
      await db.put('services', {
        id: 'srv_botox',
        name: 'Tiêm Botox (Xóa nhăn / Gọn hàm)',
        category: 'filler_botox',
        defaultCycleDays: 120,
        defaultSessions: 1,
        defaultPrice: 3500000,
        durationMinutes: 30,
      });
    }
  }

  private async seedInitialData(db: IDBPDatabase<AmiesDB>): Promise<void> {
    const today = todayISO();
    const nowISO = new Date().toISOString();

    const services: ServiceTemplate[] = [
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

    const customers: Customer[] = [
      {
        id: 'cust_minh_anh',
        fullName: 'Nguyễn Minh Anh',
        phone: '0903456789',
        birthday: '1996-05-14',
        allergies: 'Nhạy cảm với BHA nồng độ cao (>2%)',
        skinConditions: ['Mụn ẩn', 'Da nhạy cảm', 'Triệt lông nách'],
        pathologyNotes: 'Vùng chữ T dễ đổ dầu, hai bên má mỏng và dễ ửng đỏ khi thay đổi thời tiết.',
        treatmentProtocol: 'Làm sạch dịu nhẹ + Điện di HA phục hồi + Chiếu ánh sáng sinh học xanh/đỏ luân phiên.',
        homecareNotes: 'Sữa rửa mặt Cetaphil, Serum B5 La Roche-Posay, Kem chống nắng vật lý.',
        deviceSettings: 'Diode Laser 808nm: Mức 14J, tần số 3Hz, làm lạnh -4°C.',
        createdAt: nowISO,
        updatedAt: nowISO,
      },
      {
        id: 'cust_thao_vy',
        fullName: 'Trần Thảo Vy',
        phone: '0918234567',
        birthday: '1994-11-20',
        skinConditions: ['Mụn viêm', 'Da dầu lỗ chân lông to'],
        pathologyNotes: 'Mụn viêm tập trung vùng cằm và quai hàm do nội tiết, có thâm sau mụn.',
        treatmentProtocol: 'Lấy nhân mụn chuẩn y khoa 7 ngày/lần + Peel BHA dịu nhẹ mỗi 2 tuần.',
        homecareNotes: 'Chấm mụn Benzoyl Peroxide 2.5%, dưỡng ẩm Oil-free.',
        deviceSettings: 'Đèn LED xanh 415nm 20 phút sau nặn mụn.',
        createdAt: nowISO,
        updatedAt: nowISO,
      },
      {
        id: 'cust_ngoc_han',
        fullName: 'Lê Ngọc Hân',
        phone: '0987654321',
        birthday: '1991-03-08',
        allergies: 'Dị ứng hương liệu mạnh',
        skinConditions: ['Nám / Tàn nhang', 'Lão hóa'],
        pathologyNotes: 'Nám mảng nhẹ hai gò má, da thiếu ẩm vùng mắt.',
        treatmentProtocol: 'Điện di Vitamin C + Tranexamic Acid kết hợp nâng cơ RF mỗi 14 ngày.',
        homecareNotes: 'Kem chống nắng SPF50+ PA++++, serum Arbutin buổi tối.',
        deviceSettings: 'RF 40°C vùng má 15 phút.',
        createdAt: nowISO,
        updatedAt: nowISO,
      },
      {
        id: 'cust_thanh_truc',
        fullName: 'Phạm Thanh Trúc',
        phone: '0933112233',
        birthday: '1999-08-25',
        skinConditions: ['Triệt lông tay/chân', 'Triệt lông bikini'],
        pathologyNotes: 'Nang lông dày vùng cẳng chân, không có viêm nang lông.',
        treatmentProtocol: 'Triệt Diode Laser định kỳ 25-30 ngày/lần, bôi gel nha đam làm dịu.',
        homecareNotes: 'Tẩy tế bào chết body 2 lần/tuần, dưỡng ẩm body lotion không cồn.',
        deviceSettings: 'Diode Laser: Cẳng chân 18J, Tay 15J.',
        createdAt: nowISO,
        updatedAt: nowISO,
      },
      {
        id: 'cust_kim_ngan',
        fullName: 'Võ Kim Ngân',
        phone: '0977889900',
        birthday: '1995-01-12',
        skinConditions: ['Sẹo rỗ', 'Da dầu lỗ chân lông to'],
        pathologyNotes: 'Sẹo đáy nhọn nhẹ vùng hai má sau mụn tuổi dậy thì.',
        treatmentProtocol: 'Phi kim tế bào gốc thực vật 21 ngày/lần, phục hồi biểu bì.',
        homecareNotes: 'Tế bào gốc EGF phục hồi 5 ngày đầu sau phi kim, tránh nắng tuyệt đối.',
        deviceSettings: 'Đầu kim 1.0mm vùng má, 0.5mm vùng trán.',
        createdAt: nowISO,
        updatedAt: nowISO,
      },
    ];

    const packages: CustomerPackage[] = [
      {
        id: 'pkg_1',
        customerId: 'cust_minh_anh',
        serviceName: 'Triệt lông nách Diode Laser',
        category: 'hair_removal',
        cycleDays: 25,
        totalSessions: 10,
        usedSessions: 8,
        totalPrice: 1500000,
        paidAmount: 1500000,
        purchasedAt: addDaysISO(today, -200),
        nextDueDate: today,
        status: 'active',
        notes: 'Lông mọc thưa rõ rệt, chỉ còn tơ mảnh.',
      },
      {
        id: 'pkg_2',
        customerId: 'cust_thao_vy',
        serviceName: 'Điều trị mụn chuẩn Y khoa',
        category: 'acne_treatment',
        cycleDays: 7,
        totalSessions: 8,
        usedSessions: 4,
        totalPrice: 3200000,
        paidAmount: 2000000,
        purchasedAt: addDaysISO(today, -30),
        nextDueDate: addDaysISO(today, -2),
        status: 'active',
        notes: 'Khách hẹn đóng phần còn lại ở buổi thứ 5.',
      },
      {
        id: 'pkg_3',
        customerId: 'cust_ngoc_han',
        serviceName: 'Chăm sóc da chuyên sâu Phục hồi',
        category: 'skincare',
        cycleDays: 14,
        totalSessions: 6,
        usedSessions: 5,
        totalPrice: 2400000,
        paidAmount: 2400000,
        purchasedAt: addDaysISO(today, -75),
        nextDueDate: addDaysISO(today, 2),
        status: 'active',
      },
      {
        id: 'pkg_4',
        customerId: 'cust_thanh_truc',
        serviceName: 'Triệt lông tay/chân Diode Laser',
        category: 'hair_removal',
        cycleDays: 30,
        totalSessions: 10,
        usedSessions: 3,
        totalPrice: 3800000,
        paidAmount: 2500000,
        purchasedAt: addDaysISO(today, -90),
        nextDueDate: addDaysISO(today, 1),
        status: 'active',
      },
      {
        id: 'pkg_5',
        customerId: 'cust_kim_ngan',
        serviceName: 'Phi kim tái tạo & Phục hồi da',
        category: 'skincare',
        cycleDays: 21,
        totalSessions: 6,
        usedSessions: 2,
        totalPrice: 4500000,
        paidAmount: 3000000,
        purchasedAt: addDaysISO(today, -45),
        nextDueDate: addDaysISO(today, -1),
        status: 'active',
      },
    ];

    const sessionLogs: SessionLog[] = [
      {
        id: 'log_1',
        packageId: 'pkg_1',
        customerId: 'cust_minh_anh',
        sessionNumber: 8,
        date: addDaysISO(today, -25),
        technicianName: 'KTV Lan',
        skinStatusNote: 'Vùng da sáng, không kích ứng sau triệt.',
        nextSuggestedDate: today,
        createdAt: nowISO,
      },
      {
        id: 'log_2',
        packageId: 'pkg_2',
        customerId: 'cust_thao_vy',
        sessionNumber: 4,
        date: addDaysISO(today, -9),
        technicianName: 'KTV Hương',
        skinStatusNote: 'Giảm 70% mụn viêm vùng cằm, còn ít mụn ẩn.',
        nextSuggestedDate: addDaysISO(today, -2),
        createdAt: nowISO,
      },
    ];

    const payments: PaymentRecord[] = [
      {
        id: 'pay_1',
        packageId: 'pkg_1',
        customerId: 'cust_minh_anh',
        amount: 1500000,
        method: 'transfer',
        paidAt: addDaysISO(today, -200),
        note: 'Thanh toán đủ khi mở gói',
      },
      {
        id: 'pay_2',
        packageId: 'pkg_2',
        customerId: 'cust_thao_vy',
        amount: 2000000,
        method: 'transfer',
        paidAt: addDaysISO(today, -30),
        note: 'Đặt cọc đợt 1',
      },
      {
        id: 'pay_3',
        packageId: 'pkg_4',
        customerId: 'cust_thanh_truc',
        amount: 2500000,
        method: 'cash',
        paidAt: addDaysISO(today, -90),
        note: 'Thanh toán đợt 1',
      },
      {
        id: 'pay_4',
        packageId: 'pkg_5',
        customerId: 'cust_kim_ngan',
        amount: 3000000,
        method: 'transfer',
        paidAt: addDaysISO(today, -45),
        note: 'Chuyển khoản Vietcombank',
      },
    ];

    const bookings: Booking[] = [
      {
        id: 'bk_1',
        date: today,
        timeSlot: '10:30',
        customerId: 'cust_minh_anh',
        packageId: 'pkg_1',
        customerName: 'Nguyễn Minh Anh',
        customerPhone: '0903456789',
        serviceName: 'Triệt lông nách Diode Laser',
        note: 'Buổi thứ 9 trong gói',
        status: 'confirmed',
        source: 'admin_manual',
        createdAt: nowISO,
        updatedAt: nowISO,
      },
      {
        id: 'bk_2',
        date: today,
        timeSlot: '15:00',
        customerName: 'Hoàng Bảo Ngọc',
        customerPhone: '0908112244',
        serviceName: 'Làm móng Gel Design Hàn Quốc',
        note: 'Muốn làm mẫu mắt mèo hồng pastel',
        status: 'pending',
        source: 'customer_online',
        createdAt: nowISO,
        updatedAt: nowISO,
      },
      {
        id: 'bk_3',
        date: addDaysISO(today, 1),
        timeSlot: '09:00',
        customerId: 'cust_thanh_truc',
        packageId: 'pkg_4',
        customerName: 'Phạm Thanh Trúc',
        customerPhone: '0933112233',
        serviceName: 'Triệt lông tay/chân Diode Laser',
        status: 'confirmed',
        source: 'customer_online',
        createdAt: nowISO,
        updatedAt: nowISO,
      },
    ];

    const tx = db.transaction(
      ['services', 'customers', 'packages', 'sessionLogs', 'payments', 'bookings'],
      'readwrite'
    );
    await Promise.all([
      ...services.map((s) => tx.objectStore('services').put(s)),
      ...customers.map((c) => tx.objectStore('customers').put(c)),
      ...packages.map((p) => tx.objectStore('packages').put(p)),
      ...sessionLogs.map((l) => tx.objectStore('sessionLogs').put(l)),
      ...payments.map((p) => tx.objectStore('payments').put(p)),
      ...bookings.map((b) => tx.objectStore('bookings').put(b)),
      tx.done,
    ]);
  }

  async getSettings(): Promise<AppSettings> {
    const db = await this.getDB();
    const record = await db.get('settings', 'main');
    if (!record) return DEFAULT_SETTINGS;
    const { id: _id, ...settings } = record;
    return settings;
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
    await db.delete('customers', id);
  }

  async listCustomerPhotos(customerId: string): Promise<CustomerPhoto[]> {
    const c = await this.getCustomer(customerId);
    return c?.skinPhotos || [];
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
    await db.delete('packages', id);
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

    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      settings,
      services,
      customers,
      packages,
      sessionLogs,
      payments,
      bookings,
      slotOverrides,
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
      'bookings',
      'slotOverrides',
    ] as const;
    const tx = db.transaction([...stores], 'readwrite');
    for (const s of stores) {
      await tx.objectStore(s).clear();
    }
    await tx.objectStore('settings').put({ ...payload.settings, id: 'main' });
    for (const s of payload.services ?? []) await tx.objectStore('services').put(s);
    for (const c of payload.customers ?? []) await tx.objectStore('customers').put(c);
    for (const p of payload.packages ?? []) await tx.objectStore('packages').put(p);
    for (const l of payload.sessionLogs ?? []) await tx.objectStore('sessionLogs').put(l);
    for (const pay of payload.payments ?? []) await tx.objectStore('payments').put(pay);
    for (const b of payload.bookings ?? []) await tx.objectStore('bookings').put(b);
    for (const o of payload.slotOverrides ?? []) await tx.objectStore('slotOverrides').put(o);
    await tx.done;
  }
}
