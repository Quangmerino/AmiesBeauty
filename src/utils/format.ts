import { format, parseISO, differenceInCalendarDays, addDays } from 'date-fns';
import { vi } from 'date-fns/locale';
import type {
  ServiceCategory,
  BookingStatus,
  ExpenseCategory,
  PaymentType,
} from '../types/models';

export function formatVND(amount: number): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

export function formatShortVND(amount: number): string {
  if (amount >= 1_000_000) {
    const m = amount / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}tr`;
  }
  if (amount >= 1_000) {
    return `${Math.round(amount / 1_000)}k`;
  }
  return `${amount}đ`;
}

export function todayISO(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function addDaysISO(dateStr: string, days: number): string {
  const base = parseISO(dateStr);
  return format(addDays(base, days), 'yyyy-MM-dd');
}

export function diffDaysFromToday(dateStr: string): number {
  const today = parseISO(todayISO());
  const target = parseISO(dateStr);
  return differenceInCalendarDays(target, today);
}

export function formatDateVN(dateStr?: string): string {
  if (!dateStr) return '—';
  try {
    return format(parseISO(dateStr), 'dd/MM/yyyy');
  } catch {
    return dateStr;
  }
}

export function formatDateFullVN(dateStr: string): string {
  try {
    return format(parseISO(dateStr), 'EEEE, dd/MM/yyyy', { locale: vi });
  } catch {
    return dateStr;
  }
}

export function normalizePhone(phone: string): string {
  return phone.replace(/[^\d]/g, '');
}

export function generateId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export const CATEGORY_LABELS: Record<ServiceCategory, string> = {
  hair_removal: 'Triệt lông',
  skincare: 'Chăm sóc da',
  acne_treatment: 'Điều trị mụn',
  filler_botox: 'Tiêm Filler / Botox',
  nail: 'Làm móng (Nail)',
  lash: 'Nối mi (Lash)',
  other: 'Dịch vụ khác',
};

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  completed: 'Hoàn thành',
  cancelled: 'Đã hủy',
  no_show: 'Không đến',
};

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  supplies: 'Mỹ phẩm & Vật tư',
  rent: 'Mặt bằng',
  utilities: 'Điện / Nước / Net',
  salary: 'Lương & Hoa hồng',
  marketing: 'Quảng cáo & Ưu đãi',
  other: 'Chi phí khác',
};

export const PAYMENT_TYPE_LABELS: Record<PaymentType, string> = {
  package: 'Gói liệu trình',
  single_service: 'Dịch vụ lẻ',
  product: 'Mỹ phẩm mang về',
};

export const PHOTO_TAG_LABELS: Record<'before' | 'after' | 'progress', string> = {
  before: 'Trước điều trị',
  progress: 'Trong liệu trình',
  after: 'Sau điều trị',
};

export const SKIN_CONDITION_PRESETS = [
  'Mụn ẩn',
  'Mụn viêm',
  'Nám / Tàn nhang',
  'Sẹo rỗ',
  'Da nhạy cảm',
  'Lão hóa',
  'Da dầu lỗ chân lông to',
  'Tiêm Filler',
  'Tiêm Botox',
  'Triệt lông nách',
  'Triệt lông tay/chân',
  'Triệt lông bikini',
];
