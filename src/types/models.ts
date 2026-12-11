export type ServiceCategory =
  | 'hair_removal'
  | 'skincare'
  | 'acne_treatment'
  | 'filler_botox'
  | 'nail'
  | 'lash'
  | 'other';

export interface ServiceTemplate {
  id: string;
  name: string;
  category: ServiceCategory;
  defaultCycleDays: number;
  defaultSessions: number;
  defaultPrice: number;
  durationMinutes: number;
  publicDescription?: string;
  imageUrl?: string;
  displayPriority?: number;
  isPublished?: boolean;
  publicOffers?: { label: string; sessions: number; price: number; featured?: boolean }[];
}

export interface SpaProduct {
  id: string;
  name: string;
  category: string;
  description: string;
  price: number;
  size?: string;
  imageUrl?: string;
  displayPriority: number;
  isPublished: boolean;
  updatedAt: string;
}

export interface SpaAppointment {
  id: string;
  title: string;
  date: string;
  time: string;
  durationMinutes: number;
  customerName?: string;
  customerPhone?: string;
  serviceName?: string;
  note?: string;
  status: 'planned' | 'completed' | 'cancelled';
  createdAt: string;
  updatedAt: string;
}

/** Legacy records remain in Firestore for historical reference. */
export interface SlotOverride {
  id: string;
  date: string;
  timeSlot: string;
  maxCapacity: number;
  isClosed: boolean;
  reason?: string;
}

export interface Technician {
  id: string;
  name: string;
  role?: string;
  commissionPerSession?: number;
  active: boolean;
}

export interface CustomerPhoto {
  id: string;
  dataUrl: string;
  caption?: string;
  takenAt: string;
  sessionLogId?: string;
  tag?: 'before' | 'after' | 'progress';
}

export interface Customer {
  id: string;
  fullName: string;
  phone: string;
  birthday?: string;
  allergies?: string;
  skinConditions: string[];
  pathologyNotes: string;
  treatmentProtocol: string;
  homecareNotes?: string;
  deviceSettings?: string;
  skinPhotos?: CustomerPhoto[];
  createdAt: string;
  updatedAt: string;
}

export interface SessionLog {
  id: string;
  packageId: string;
  customerId: string;
  sessionNumber: number;
  date: string;
  technicianName?: string;
  skinStatusNote: string;
  nextSuggestedDate?: string;
  createdAt: string;
}

export type PaymentType = 'package' | 'single_service' | 'product';

export interface PaymentRecord {
  id: string;
  packageId?: string;
  customerId?: string;
  customerName?: string;
  type?: PaymentType;
  itemName?: string;
  technicianName?: string;
  amount: number;
  method: 'cash' | 'transfer';
  paidAt: string;
  note?: string;
}

export type ExpenseCategory =
  | 'supplies'
  | 'rent'
  | 'utilities'
  | 'salary'
  | 'marketing'
  | 'other';

export interface ExpenseRecord {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  date: string;
  note?: string;
  createdAt: string;
}

export interface CustomerPackage {
  id: string;
  customerId: string;
  serviceName: string;
  category: ServiceCategory;
  cycleDays: number;
  totalSessions: number;
  usedSessions: number;
  totalPrice: number;
  paidAmount: number;
  purchasedAt: string;
  nextDueDate?: string;
  lastRemindedAt?: string;
  status: 'active' | 'completed' | 'paused';
  notes?: string;
}

export type BookingStatus =
  | 'pending'
  | 'confirmed'
  | 'completed'
  | 'cancelled'
  | 'no_show';

export interface Booking {
  id: string;
  date: string;
  timeSlot: string;
  customerId?: string;
  packageId?: string;
  customerName: string;
  customerPhone: string;
  serviceName: string;
  technicianName?: string;
  note?: string;
  status: BookingStatus;
  source: 'customer_online' | 'admin_manual';
  createdAt: string;
  updatedAt: string;
}

export interface AppSettings {
  spaName: string;
  spaPhone: string;
  spaZaloPhone: string;
  spaAddress?: string;
  /** Legacy booking configuration retained for older backups only. */
  defaultTimeSlots: string[];
  defaultSlotCapacity: number;
  holdSlotOnPending: boolean;
  technicians?: Technician[];
}

export interface NewsArticle {
  id: string;
  title: string;
  summary: string;
  url: string;
  imageUrl?: string;
  sourceName: string;
  category: 'dermatology' | 'nail' | 'lash';
  publishedAt: string;
}

export interface ExportDataPayload {
  version: number;
  exportedAt: string;
  settings: AppSettings;
  services: ServiceTemplate[];
  customers: Customer[];
  packages: CustomerPackage[];
  sessionLogs: SessionLog[];
  payments: PaymentRecord[];
  expenses?: ExpenseRecord[];
  bookings?: Booking[];
  slotOverrides?: SlotOverride[];
  appointments?: SpaAppointment[];
  products?: SpaProduct[];
}
