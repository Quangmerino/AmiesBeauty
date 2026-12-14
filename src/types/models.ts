export type ServiceCategory =
  | 'hair_removal'
  | 'skincare'
  | 'hair_wash'
  | 'acne_treatment'
  | 'filler_botox'
  | 'nail'
  | 'lash'
  | 'other';

export type CustomerServiceGroup =
  | 'skincare'
  | 'hair_wash'
  | 'nail'
  | 'lash'
  | 'hair_removal';

export interface CustomerServiceDetail {
  conditionNote?: string;
  preferenceNote?: string;
  productOrSpec?: string;
}

export interface ServiceOffer {
  label: string;
  sessions: number;
  price: number;
  featured?: boolean;
}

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
  publicOffers?: ServiceOffer[];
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
  customerId?: string;
  packageId?: string;
  customerName?: string;
  customerPhone?: string;
  serviceName?: string;
  technicianName?: string;
  note?: string;
  status: 'planned' | 'completed' | 'cancelled';
  createdAt: string;
  updatedAt: string;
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

export type CustomerSource =
  | 'facebook'
  | 'tiktok'
  | 'zalo'
  | 'referral'
  | 'walk_in'
  | 'other';

export interface Customer {
  id: string;
  fullName: string;
  phone: string;
  birthday?: string;
  source?: CustomerSource;
  allergies?: string;
  serviceGroups?: CustomerServiceGroup[];
  serviceDetails?: Partial<Record<CustomerServiceGroup, CustomerServiceDetail>>;
  skinConditions: string[];
  pathologyNotes: string;
  treatmentProtocol: string;
  homecareNotes?: string;
  deviceSettings?: string;
  skinPhotos?: CustomerPhoto[];
  lastVisitDate?: string;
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
  expiresAt?: string;
  nextDueDate?: string;
  lastRemindedAt?: string;
  status: 'active' | 'completed' | 'paused';
  notes?: string;
}

export interface AppSettings {
  spaName: string;
  spaPhone: string;
  spaZaloPhone: string;
  spaAddress?: string;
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
  appointments?: SpaAppointment[];
  products?: SpaProduct[];
}
