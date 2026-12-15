import { format, parseISO, differenceInCalendarDays, addDays } from 'date-fns';
import type {
  Customer,
  CustomerServiceGroup,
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
  const value = Math.round(Number(amount) || 0);
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  const fmt = (n: number) =>
    new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(n);
  if (abs >= 1_000_000_000) return `${sign}${fmt(abs / 1_000_000_000)} tỷ`;
  // 999.500đ làm tròn thành 1tr (không hiển thị "1000k")
  if (abs >= 999_500) return `${sign}${fmt(Math.round(abs / 100_000) / 10)}tr`;
  if (abs >= 1_000) return `${sign}${Math.round(abs / 1_000)}k`;
  return `${sign}${abs}đ`;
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

/** Chuẩn hóa SĐT Việt Nam: bỏ ký tự lạ, đổi đầu +84/84 thành 0 */
export function normalizePhone(phone: string): string {
  let digits = (phone || '').replace(/[^\d]/g, '');
  if (digits.startsWith('84') && digits.length >= 11) digits = `0${digits.slice(2)}`;
  return digits;
}

/** SĐT di động/cố định VN hợp lệ: 10 chữ số bắt đầu bằng 0 (chấp nhận 10–11 số cho máy bàn) */
export function isValidVNPhone(phone: string): boolean {
  const digits = normalizePhone(phone);
  return /^0\d{9,10}$/.test(digits);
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
  const [hh, mm] = (time || '00:00').split(':').map(Number);
  const total = ((hh || 0) * 60 + (mm || 0) - minutes + 24 * 60) % (24 * 60);
  const nh = Math.floor(total / 60);
  const nm = total % 60;
  return `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`;
}

/**
 * Tính thời điểm báo thức thực tế (có xét qua nửa đêm) và khoảng cách tới hiện tại.
 * Dùng để chỉ cho đặt Báo thức iPhone khi lịch hẹn nằm trong 24 giờ tới
 * (vì phím tắt Báo thức của iOS chỉ đặt theo giờ, không theo ngày).
 */
export function getAlarmInfo(date: string, time: string, leadMinutes = 15) {
  const [y, m, d] = (date || todayISO()).split('-').map(Number);
  const [hh, mm] = (time || '09:00').split(':').map(Number);
  const appointmentAt = new Date(y, (m || 1) - 1, d || 1, Number.isFinite(hh) ? hh : 9, Number.isFinite(mm) ? mm : 0, 0);
  const alarmAt = new Date(appointmentAt.getTime() - leadMinutes * 60_000);
  const now = new Date();
  const msUntilAlarm = alarmAt.getTime() - now.getTime();
  const alarmDate = format(alarmAt, 'yyyy-MM-dd');
  return {
    appointmentAt,
    alarmAt,
    alarmTime: format(alarmAt, 'HH:mm'),
    alarmDate,
    /** Báo thức rơi vào ngày hôm trước lịch hẹn (VD: hẹn 00:10 → 23:55 hôm trước) */
    isPreviousDay: alarmDate !== date,
    isPast: msUntilAlarm <= 0,
    /** Có thể đặt bằng Báo thức iPhone (chỉ đúng khi sẽ kêu trong vòng 24 giờ tới) */
    canUseClockAlarm: msUntilAlarm > 0 && msUntilAlarm <= 24 * 60 * 60_000,
    msUntilAlarm,
  };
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
  rows: (string | number | undefined)[] [],
  options: { textColumns?: number[] } = {}
): void {
  const textCols = new Set(options.textColumns || []);
  const escape = (val: string | number | undefined, colIndex: number) => {
    let s = String(val ?? '');
    // Chặn chèn công thức Excel (=, +, -, @) từ dữ liệu người dùng nhập
    if (typeof val === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    // Giữ số 0 đầu của SĐT khi mở bằng Excel
    if (textCols.has(colIndex) && s) return `="${s.replace(/"/g, '""')}"`;
    if (/[",\n\r;]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const lines = [
    'sep=,',
    headers.map((h, i) => escape(h, -1 - i)).join(','),
    ...rows.map((r) => r.map((v, i) => escape(v, i)).join(',')),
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
  // Hoãn thu hồi URL để Safari/iOS kịp tải file
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export const CATEGORY_LABELS: Record<ServiceCategory, string> = {
  hair_removal: 'Triệt lông',
  skincare: 'Chăm sóc da',
  hair_wash: 'Gội đầu dưỡng sinh',
  acne_treatment: 'Điều trị mụn',
  filler_botox: 'Tiêm Filler / Botox',
  nail: 'Làm móng (Nail)',
  lash: 'Nối mi (Lash)',
  other: 'Dịch vụ khác',
};

export interface CustomerServiceGroupConfig {
  key: CustomerServiceGroup;
  label: string;
  shortLabel: string;
  tags: string[];
  allergyPlaceholder: string;
  fields: {
    conditionLabel: string;
    conditionPlaceholder: string;
    preferenceLabel: string;
    preferencePlaceholder: string;
    productOrSpecLabel: string;
    productOrSpecPlaceholder: string;
    extraSpecLabel?: string;
    extraSpecPlaceholder?: string;
  };
}

export const CUSTOMER_SERVICE_GROUPS: CustomerServiceGroupConfig[] = [
  {
    key: 'skincare',
    label: 'Chăm sóc da',
    shortLabel: 'Chăm sóc da',
    tags: [
      'Mụn ẩn',
      'Mụn viêm',
      'Nám / Tàn nhang',
      'Sẹo rỗ',
      'Da nhạy cảm',
      'Da khô / Thiếu ẩm',
      'Da dầu lỗ chân lông to',
      'Lão hóa',
      'Phục hồi / Peel da',
      'Tiêm Filler / Botox',
    ],
    allergyPlaceholder: 'VD: Dị ứng BHA, hương liệu, retinol...',
    fields: {
      conditionLabel: 'Mô tả tình trạng / bệnh lý da',
      conditionPlaceholder: 'Tình trạng da, vùng mụn/nám, độ nhạy cảm...',
      preferenceLabel: 'Phương pháp & Phác đồ điều trị',
      preferencePlaceholder: 'Phác đồ buổi điều trị, liệu trình đề xuất...',
      productOrSpecLabel: 'Sản phẩm chăm sóc tại nhà',
      productOrSpecPlaceholder: 'VD: SRM Cetaphil, Serum B5, KCN...',
      extraSpecLabel: 'Thông số máy / Liều lượng (Laser, Filler, Botox)',
      extraSpecPlaceholder: 'VD: Diode Laser 14J, Juvederm 1cc môi, Botox 40U...',
    },
  },
  {
    key: 'hair_wash',
    label: 'Gội đầu dưỡng sinh',
    shortLabel: 'Gội đầu',
    tags: [
      'Đau mỏi cổ vai gáy',
      'Mất ngủ / Stress',
      'Rụng tóc',
      'Da đầu dầu',
      'Da đầu gàu / Ngứa',
      'Tóc khô xơ',
      'Thích ấn huyệt mạnh',
      'Thích lực nhẹ nhàng',
      'Thảo dược tự nhiên',
    ],
    allergyPlaceholder: 'VD: Dị ứng tinh dầu sả/gừng, nhạy cảm nước quá nóng...',
    fields: {
      conditionLabel: 'Tình trạng da đầu & cổ vai gáy',
      conditionPlaceholder: 'VD: Da đầu dầu, hay đau mỏi vai gáy, khó ngủ...',
      preferenceLabel: 'Lực massage & Yêu cầu riêng',
      preferencePlaceholder: 'VD: Lực vừa - mạnh vùng vai gáy, nước ấm, không xông mặt...',
      productOrSpecLabel: 'Thảo dược / Dầu gội & Tinh dầu ưa thích',
      productOrSpecPlaceholder: 'VD: Nước gội bồ kết, tinh dầu bưởi, ủ xả phục hồi...',
    },
  },
  {
    key: 'nail',
    label: 'Nail',
    shortLabel: 'Nail',
    tags: [
      'Móng mỏng yếu',
      'Móng ngắn',
      'Sơn gel trơn',
      'Úp móng / Nối bột',
      'Vẽ nail / Đính đá',
      'Mắt mèo / Ombre',
      'French đầu móng',
      'Chăm sóc da tay/chân',
      'Form ngắn tự nhiên',
    ],
    allergyPlaceholder: 'VD: Nhạy cảm acetone, dễ rát khi hơ đèn UV...',
    fields: {
      conditionLabel: 'Form móng & Độ dài ưa thích',
      conditionPlaceholder: 'VD: Form hạnh nhân ngắn, vuông bo góc, oval tự nhiên...',
      preferenceLabel: 'Tone màu & Phong cách yêu thích',
      preferencePlaceholder: 'VD: Nude hồng thạch, đỏ rượu, Hàn Quốc nhẹ nhàng...',
      productOrSpecLabel: 'Tình trạng móng & Lưu ý kỹ thuật',
      productOrSpecPlaceholder: 'VD: Móng mỏng cần sơn cứng móng, da khóe mỏng dễ chảy máu...',
    },
  },
  {
    key: 'lash',
    label: 'Mi',
    shortLabel: 'Mi',
    tags: [
      'Mi thật thưa / yếu',
      'Mi thật khỏe',
      'Mi Classic tự nhiên',
      'Mi Volume / Katun',
      'Mi thiết kế / Mi Thái',
      'Mi mắt mèo / Baby Doll',
      'Uốn mi Collagen',
      'Mắt nhạy cảm / dễ cay',
      'Dặm mi định kỳ',
    ],
    allergyPlaceholder: 'VD: Mắt dễ cay keo, đeo kính áp tròng...',
    fields: {
      conditionLabel: 'Dáng mi & Kiểu nối yêu thích',
      conditionPlaceholder: 'VD: Mi Classic tự nhiên, Katun, Đuôi cá, Baby Doll...',
      preferenceLabel: 'Thông số mi (Độ cong / Độ dài / Độ dày)',
      preferencePlaceholder: 'VD: Cong C/CC, dài 9-10-11mm, dày 0.07...',
      productOrSpecLabel: 'Keo nối & Lưu ý tình trạng mắt/mi thật',
      productOrSpecPlaceholder: 'VD: Dùng keo ít cay, mắt hay chảy nước mắt, mi thật yếu...',
    },
  },
  {
    key: 'hair_removal',
    label: 'Triệt lông',
    shortLabel: 'Triệt lông',
    tags: [
      'Triệt nách',
      'Triệt tay',
      'Triệt chân',
      'Triệt mép / mặt',
      'Triệt bikini',
      'Triệt toàn thân',
      'Lông cứng / rậm',
      'Viêm nang lông',
      'Da nhạy cảm / dễ đỏ',
    ],
    allergyPlaceholder: 'VD: Da nhạy cảm nhiệt, đang dùng isotretinoin, có hình xăm vùng triệt...',
    fields: {
      conditionLabel: 'Vùng triệt & Tình trạng lông',
      conditionPlaceholder: 'VD: Nách + nửa chân, lông dày đen, có viêm nang lông nhẹ...',
      preferenceLabel: 'Thông số máy / Mức năng lượng',
      preferencePlaceholder: 'VD: Diode Laser 12-14J, tần số 3Hz, làm lạnh tối đa...',
      productOrSpecLabel: 'Phản ứng da & Lưu ý sau triệt',
      productOrSpecPlaceholder: 'VD: Da hơi ửng đỏ 30 phút, bôi gel nha đam làm dịu...',
    },
  },
];

export const CUSTOMER_SERVICE_GROUP_MAP: Record<
  CustomerServiceGroup,
  CustomerServiceGroupConfig
> = CUSTOMER_SERVICE_GROUPS.reduce(
  (acc, item) => {
    acc[item.key] = item;
    return acc;
  },
  {} as Record<CustomerServiceGroup, CustomerServiceGroupConfig>
);

export function getEffectiveCustomerServices(
  customer?: Pick<Customer, 'serviceGroups' | 'pathologyNotes' | 'treatmentProtocol' | 'homecareNotes' | 'deviceSettings'>
): CustomerServiceGroup[] {
  if (customer?.serviceGroups && customer.serviceGroups.length > 0) {
    return customer.serviceGroups;
  }
  return ['skincare'];
}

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
