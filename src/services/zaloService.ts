import { formatDateVN, normalizePhone } from '../utils/format';

export interface ZaloReminderParams {
  spaName: string;
  customerName: string;
  phone: string;
  serviceName: string;
  remainingSessions?: number;
  dueDate?: string;
  timeSlot?: string;
}

export function buildZaloMessage(params: ZaloReminderParams): string {
  const shortName =
    params.customerName.trim().split(' ').slice(-1)[0] || params.customerName;
  const dateText = params.dueDate ? formatDateVN(params.dueDate) : 'sắp tới';
  const sessionInfo =
    typeof params.remainingSessions === 'number'
      ? ` (còn ${params.remainingSessions} buổi)`
      : '';
  const timeInfo = params.timeSlot ? ` lúc ${params.timeSlot}` : '';

  return `Chào chị ${shortName}, ${params.spaName} nhắc lịch hẹn ${params.serviceName}${sessionInfo} vào ngày ${dateText}${timeInfo}. Chị xác nhận giúp em khung giờ thuận tiện để bên em giữ chỗ chu đáo cho mình nhé!`;
}

export async function openZaloWithMessage(
  phone: string,
  message: string
): Promise<boolean> {
  let copied = false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(message);
      copied = true;
    }
  } catch {
    copied = false;
  }

  const cleanPhone = normalizePhone(phone);
  const zaloUrl = `https://zalo.me/${cleanPhone}`;
  window.open(zaloUrl, '_blank', 'noopener,noreferrer');
  return copied;
}

export async function openZaloWithReminder(
  params: ZaloReminderParams
): Promise<boolean> {
  return openZaloWithMessage(params.phone, buildZaloMessage(params));
}

export async function openZaloWithBirthday(params: {
  spaName: string;
  customerName: string;
  phone: string;
}): Promise<boolean> {
  const shortName =
    params.customerName.trim().split(' ').slice(-1)[0] || params.customerName;
  const message = `Chúc mừng sinh nhật chị ${shortName}! ${params.spaName} kính chúc chị luôn rạng rỡ, trẻ đẹp và hạnh phúc. Nhân dịp đặc biệt này, bên em gửi tặng chị ưu đãi chăm sóc da tháng sinh nhật — chị nhắn em để đặt lịch nhé!`;
  return openZaloWithMessage(params.phone, message);
}
