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
  /** Buổi check-in đã trừ khi hoàn thành lịch (tránh trừ 2 lần khi Mở lại) */
  checkinLogId?: string;
  createdAt: string;
  updatedAt: string;
}

export type TechnicianPayType = 'commission_only' | 'base_salary';

export interface CommissionRule {
  /** 'percent': % trên doanh thu; 'fixed': số tiền cố định mỗi buổi/lần */
  mode: 'percent' | 'fixed';
  value: number;
}

export interface Technician {
  id: string;
  name: string;
  role?: string;
  /** 'commission_only': không ăn lương cứng (mức % cao hơn); 'base_salary': có lương cứng */
  payType?: TechnicianPayType;
  /** Lương cứng tham khảo / tháng (chỉ dùng khi payType === 'base_salary') */
  baseSalary?: number;
  /** Mức chia sẻ doanh thu theo từng nhóm dịch vụ */
  commissionRules?: Partial<Record<ServiceCategory, CommissionRule>>;
  /** Mức tour cố định/buổi mặc định (dự phòng khi nhóm dịch vụ chưa cài quy tắc riêng) */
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
  technicianId?: string;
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
  /** Nhóm dịch vụ cho khoản thu lẻ (để tính chia sẻ doanh thu KTV theo nhóm) */
  serviceCategory?: ServiceCategory;
  itemName?: string;
  technicianId?: string;
  technicianName?: string;
  amount: number;
  method: 'cash' | 'transfer';
  paidAt: string;
  note?: string;
  /** Đánh dấu khi khách/gói đã bị xóa — giữ phiếu thu để không làm đổi doanh thu cũ */
  orphaned?: boolean;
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
  /** 'package' (mặc định): gói liệu trình có số buổi; 'debt': khoản ghi nợ độc lập */
  kind?: 'package' | 'debt';
  serviceName: string;
  category: ServiceCategory;
  cycleDays: number;
  totalSessions: number;
  usedSessions: number;
  totalPrice: number;
  paidAmount: number;
  purchasedAt: string;
  expiresAt?: string;
  /** Hạn hẹn thanh toán công nợ (YYYY-MM-DD, tùy chọn) */
  debtDueDate?: string;
  nextDueDate?: string;
  lastRemindedAt?: string;
  /** Tạm ẩn khỏi danh sách nhắc tới hết ngày này (không thay đổi nextDueDate thật) */
  snoozedUntil?: string;
  /** Ngày bắt đầu bảo lưu, dùng để dời ngày hẹn khi mở lại gói */
  pausedAt?: string;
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
