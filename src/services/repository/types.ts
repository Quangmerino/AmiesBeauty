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
  init(): Promise<void>;

  /** Ghi nhiều document nguyên tử trong 1 batch */
  writeAll(ops: WriteOp[]): Promise<void>;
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
  /** Dọn các mục thừa trên publicCatalog không còn ở trạng thái hiển thị web */
  cleanupPublicCatalog(
    publishedServiceIds: string[],
    publishedProductIds: string[]
  ): Promise<number>;

  // Customers & Photos
  listCustomers(): Promise<Customer[]>;
  saveCustomer(customer: Customer): Promise<void>;
  patchCustomer(id: string, fields: Partial<Customer>): Promise<void>;
  deleteCustomer(id: string): Promise<void>;
  listCustomerPhotos(customerId: string): Promise<CustomerPhoto[]>;
  saveCustomerPhoto(customerId: string, photo: CustomerPhoto): Promise<void>;
  deleteCustomerPhoto(customerId: string, photoId: string): Promise<void>;

  // Packages
  listPackages(customerId?: string): Promise<CustomerPackage[]>;
  savePackage(pkg: CustomerPackage): Promise<void>;
  deletePackage(id: string): Promise<void>;
  countSessionLogs(packageId: string): Promise<SessionLog[]>;

  // Session Logs (on-demand by customer or date)
  listSessionLogs(opts?: { customerId?: string; sinceDate?: string }): Promise<SessionLog[]>;
  saveSessionLog(log: SessionLog): Promise<void>;
  deleteSessionLog(id: string): Promise<void>;

  // Payments (on-demand by customer or date)
  listPayments(opts?: { customerId?: string; sinceDate?: string }): Promise<PaymentRecord[]>;
  savePayment(payment: PaymentRecord): Promise<void>;
  deletePayment(id: string): Promise<void>;

  // Expenses (on-demand by date)
  listExpenses(sinceDate?: string): Promise<ExpenseRecord[]>;
  saveExpense(expense: ExpenseRecord): Promise<void>;
  deleteExpense(id: string): Promise<void>;

  // Internal Appointments
  listAppointments(): Promise<SpaAppointment[]>;
  saveAppointment(appointment: SpaAppointment): Promise<void>;
  deleteAppointment(id: string): Promise<void>;

  // Backup / Restore
  exportAll(): Promise<ExportDataPayload>;
  importAll(payload: ExportDataPayload): Promise<void>;
}
