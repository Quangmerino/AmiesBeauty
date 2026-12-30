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

export type WriteOp =
  | { type: 'set'; path: string[]; data: object }
  | { type: 'update'; path: string[]; data: Record<string, unknown> }
  | { type: 'delete'; path: string[] };

export interface DataRepository {
  init(): Promise<AppSettings>;

  /** Ghi nhiều document nguyên tử trong 1 batch */
  writeAll(ops: WriteOp[]): Promise<void>;
  writeForCustomer(customerId: string, ops: WriteOp[], visitDate?: string): Promise<string | undefined>;
  incrementPackageField(
    pkgId: string,
    field: 'usedSessions' | 'paidAmount',
    delta: number
  ): Promise<void>;

  // Settings
  getSettings(): Promise<AppSettings>;
  saveSettings(settings: AppSettings): Promise<void>;

  // Service Templates (+ publicCatalog sync)
  listServices(): Promise<ServiceTemplate[]>;
  saveService(service: ServiceTemplate): Promise<void>;
  deleteService(id: string): Promise<void>;

  // Products (+ publicCatalog sync)
  listProducts(): Promise<SpaProduct[]>;
  saveProduct(product: SpaProduct): Promise<void>;
  deleteProduct(id: string): Promise<void>;
  syncPublicCatalog(settings: AppSettings, services: ServiceTemplate[], products: SpaProduct[]): Promise<number>;

  // Customers & Photos
  listCustomers(): Promise<Customer[]>;
  patchCustomer(id: string, fields: Partial<Customer>): Promise<void>;
  deleteCustomer(id: string): Promise<Set<string>>;
  listCustomerPhotos(customerId: string): Promise<CustomerPhoto[]>;
  updatePhotoDetails(customerId: string, photoId: string, fields: Pick<CustomerPhoto, 'caption' | 'tag'>): Promise<void>;
  saveCustomerPhoto(customerId: string, photo: CustomerPhoto): Promise<void>;
  deleteCustomerPhoto(customerId: string, photoId: string): Promise<void>;

  // Packages
  listPackages(customerId?: string): Promise<CustomerPackage[]>;
  savePackage(pkg: CustomerPackage): Promise<void>;
  deletePackage(id: string): Promise<Set<string>>;
  checkin(pkg: CustomerPackage, log: SessionLog, photos: CustomerPhoto[], appointment?: SpaAppointment):
    Promise<{ pkg: CustomerPackage; linked?: SpaAppointment; lastVisit: string }>;
  undoCheckin(log: SessionLog): Promise<{ pkg: CustomerPackage; unlinked: SpaAppointment[] }>;

  // Session Logs (on-demand by customer or date)
  listSessionLogs(opts?: { customerId?: string; sinceDate?: string }): Promise<SessionLog[]>;
  saveSessionLog(log: SessionLog): Promise<void>;
  deleteSessionLog(id: string): Promise<void>;

  // Payments (on-demand by customer or date)
  listPayments(opts?: { customerId?: string; sinceDate?: string }): Promise<PaymentRecord[]>;
  collectPayment(expected: CustomerPackage, payment: PaymentRecord): Promise<CustomerPackage>;
  saveQuickSale(payment: PaymentRecord): Promise<string | undefined>;
  deletePayment(payment: PaymentRecord): Promise<CustomerPackage | null>;

  // Expenses (on-demand by date)
  listExpenses(sinceDate?: string): Promise<ExpenseRecord[]>;
  saveExpense(expense: ExpenseRecord): Promise<void>;
  deleteExpense(id: string): Promise<void>;

  // Internal Appointments
  listAppointments(): Promise<SpaAppointment[]>;
  saveAppointment(appointment: SpaAppointment, previous?: SpaAppointment): Promise<void>;
  deleteAppointment(appointment: SpaAppointment): Promise<void>;

  // Backup / Restore
  exportAll(): Promise<ExportDataPayload>;
  importAll(payload: ExportDataPayload): Promise<void>;
}
