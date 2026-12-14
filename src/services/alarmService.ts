import {
  buildAppointmentAlarmTitle,
  formatDateVN,
  subtractMinutesFromTime,
} from '../utils/format';

export const IPHONE_SHORTCUT_NAME = 'AmiesAlarm';

export interface IphoneAlarmPayload {
  alarmTime: string; // HH:mm (trước 15 phút)
  label: string;     // VD: "Làm móng cho chị Lan lúc 09:00"
  dateVN: string;    // dd/MM/yyyy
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
  const alarmTime = subtractMinutesFromTime(params.time, lead);
  const label = buildAppointmentAlarmTitle({
    serviceName: params.serviceName,
    customerName: params.customerName,
    time: params.time,
    fallbackTitle: params.fallbackTitle,
  });
  const dateVN = formatDateVN(params.date);
  // Định dạng text truyền vào Apple Shortcuts: "HH:mm|Tiêu đề báo thức"
  const rawInput = `${alarmTime}|${label}`;
  const shortcutUrl = `shortcuts://run-shortcut?name=${encodeURIComponent(
    IPHONE_SHORTCUT_NAME
  )}&input=text&text=${encodeURIComponent(rawInput)}`;

  return { alarmTime, label, dateVN, shortcutUrl };
}

export async function triggerIphoneAlarm(payload: IphoneAlarmPayload): Promise<boolean> {
  let copied = false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(`${payload.alarmTime} - ${payload.label}`);
      copied = true;
    }
  } catch {
    copied = false;
  }
  window.location.href = payload.shortcutUrl;
  return copied;
}
