import { format, parseISO, differenceInCalendarDays, addDays } from 'date-fns';
import type {
  CustomerSource,
  ExpenseCategory,
  PaymentType,
  ServiceCategory,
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

export function normalizePhone(phone: string): string {
  return phone.replace(/[^\d]/g, '');
}

/** Bỏ dấu tiếng Việt để tìm kiếm nhanh không dấu */
export function normalizeVietnamese(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export function generateId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

/** Trừ phút từ giờ HH:mm (dùng cho báo thức trước 15 phút) */
export function subtractMinutesFromTime(time: string, minutes = 15): string {
  const [hh, mm] = time.split(':').map(Number);
  const total = ((hh || 0) * 60 + (mm || 0) - minutes + 24 * 60) % (24 * 60);
  const nh = Math.floor(total / 60);
  const nm = total % 60;
  return `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`;
}

/** Tạo tiêu đề chuẩn cho báo thức & lịch iPhone: "Làm móng cho chị Lan lúc 09:00" */
export function buildAppointmentAlarmTitle(params: {
  serviceName?: string;
  customerName?: string;
  time: string;
  fallbackTitle?: string;
}): string {
  const service = params.serviceName?.trim();
  const customer = params.customerName?.trim();
  const time = params.time || '09:00';
  if (service && customer) {
    return `${service} cho chị ${customer} lúc ${time}`;
  }
  if (service) return `${service} lúc ${time}`;
  if (customer) return `Hẹn chị ${customer} lúc ${time}`;
  if (params.fallbackTitle?.trim()) return `${params.fallbackTitle.trim()} lúc ${time}`;
  return `Lịch hẹn khách lúc ${time}`;
}

/** Xuất file CSV UTF-8 BOM mở trực tiếp bằng Excel không lỗi font tiếng Việt */
export function exportToCsv(
  filename: string,
  headers: string[],
  rows: (string | number | undefined)[] []
): void {
  const escape = (val: string | number | undefined) => {
    const s = String(val ?? '');
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const lines = [
    headers.map(escape).join(','),
    ...rows.map((r) => r.map(escape).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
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

export const CUSTOMER_SOURCE_LABELS: Record<CustomerSource, string> = {
  facebook: 'Facebook',
  tiktok: 'TikTok',
  zalo: 'Zalo',
  referral: 'Khách giới thiệu',
  walk_in: 'Vãng lai',
  other: 'Nguồn khác',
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
