import { buildAppointmentAlarmTitle, formatDateVN, getAlarmInfo } from '../utils/format';

export const IPHONE_SHORTCUT_NAME = 'AmiesAlarm';

export interface IphoneAlarmPayload {
  alarmTime: string; // HH:mm (đã trừ thời gian báo trước, xét qua nửa đêm)
  alarmDate: string; // YYYY-MM-DD ngày báo thức thực sự kêu
  label: string; // VD: "Làm móng cho chị Lan lúc 09:00"
  dateVN: string; // dd/MM/yyyy (ngày hẹn)
  /** Báo thức rơi vào ngày hôm trước lịch hẹn (VD: hẹn 00:10 → 23:55 hôm trước) */
  isPreviousDay: boolean;
  /** Giờ báo thức đã qua */
  isPast: boolean;
  /**
   * Phím tắt Báo thức iOS chỉ đặt theo GIỜ (không có ngày) → chỉ đúng khi báo thức
   * sẽ kêu trong 24 giờ tới. Ngoài khoảng này phải dùng Lịch iPhone (.ics).
   */
  canUseClockAlarm: boolean;
  shortcutUrl: string;
}

export function buildIphoneAlarmPayload(params: {
  date: string;
  time: string;
  serviceName?: string;
  customerName?: string;
  fallbackTitle?: string;
  leadMinutes?: number;
}): IphoneAlarmPayload {
  const lead = params.leadMinutes ?? 15;
  const info = getAlarmInfo(params.date, params.time, lead);
  const label = buildAppointmentAlarmTitle({
    serviceName: params.serviceName,
    customerName: params.customerName,
    time: params.time,
    fallbackTitle: params.fallbackTitle,
  });
  const dateVN = formatDateVN(params.date);
  // Định dạng text truyền vào Apple Shortcuts (giữ tương thích phím tắt đã cài): "HH:mm|Tiêu đề"
  const rawInput = `${info.alarmTime}|${label.replace(/\|/g, '/')}`;
  const shortcutUrl = `shortcuts://run-shortcut?name=${encodeURIComponent(
    IPHONE_SHORTCUT_NAME
  )}&input=text&text=${encodeURIComponent(rawInput)}`;

  return {
    alarmTime: info.alarmTime,
    alarmDate: info.alarmDate,
    label,
    dateVN,
    isPreviousDay: info.isPreviousDay,
    isPast: info.isPast,
    canUseClockAlarm: info.canUseClockAlarm,
    shortcutUrl,
  };
}

/**
 * Mở phím tắt Báo thức iPhone. Trả về false nếu báo thức không hợp lệ
 * (đã qua / quá 24 giờ) — khi đó UI phải hướng sang Lịch iPhone.
 */
export function triggerIphoneAlarm(payload: IphoneAlarmPayload): boolean {
  if (!payload.canUseClockAlarm) return false;
  window.location.href = payload.shortcutUrl;
  return true;
}
