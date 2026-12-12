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

export interface DataRepository {
  mode: 'local' | 'cloud';
  init(): Promise<void>;

  // Settings
  getSettings(): Promise<AppSettings>;
  saveSettings(settings: AppSettings): Promise<void>;

  // Service Templates
  listServices(): Promise<ServiceTemplate[]>;
  saveService(service: ServiceTemplate): Promise<void>;
  deleteService(id: string): Promise<void>;

  // Customers
  listCustomers(): Promise<Customer[]>;
  getCustomer(id: string): Promise<Customer | undefined>;
  saveCustomer(customer: Customer): Promise<void>;
  deleteCustomer(id: string): Promise<void>;

  // Customer Skin Photos (subcollection on Cloud, embedded on Local)
  listCustomerPhotos(customerId: string): Promise<CustomerPhoto[]>;
  saveCustomerPhoto(customerId: string, photo: CustomerPhoto): Promise<void>;
  deleteCustomerPhoto(customerId: string, photoId: string): Promise<void>;

  // Packages
  listPackages(customerId?: string): Promise<CustomerPackage[]>;
  savePackage(pkg: CustomerPackage): Promise<void>;
  deletePackage(id: string): Promise<void>;

  // Session Logs
  listSessionLogs(customerId?: string, packageId?: string): Promise<SessionLog[]>;
  saveSessionLog(log: SessionLog): Promise<void>;
  deleteSessionLog(id: string): Promise<void>;

  // Payments
  listPayments(customerId?: string, packageId?: string): Promise<PaymentRecord[]>;
  savePayment(payment: PaymentRecord): Promise<void>;
  deletePayment(id: string): Promise<void>;

  // Expenses
  listExpenses(): Promise<ExpenseRecord[]>;
  saveExpense(expense: ExpenseRecord): Promise<void>;
  deleteExpense(id: string): Promise<void>;

  // Bookings
  listBookings(date?: string): Promise<Booking[]>;
  saveBooking(booking: Booking): Promise<void>;
  deleteBooking(id: string): Promise<void>;

  // Slot Overrides
  listSlotOverrides(date?: string): Promise<SlotOverride[]>;
  saveSlotOverride(override: SlotOverride): Promise<void>;

  listAppointments(): Promise<SpaAppointment[]>;
  saveAppointment(appointment: SpaAppointment): Promise<void>;
  deleteAppointment(id: string): Promise<void>;
  listProducts(): Promise<SpaProduct[]>;
  saveProduct(product: SpaProduct): Promise<void>;
  deleteProduct(id: string): Promise<void>;

  // Backup / Restore
  exportAll(): Promise<ExportDataPayload>;
  importAll(payload: ExportDataPayload): Promise<void>;
}
