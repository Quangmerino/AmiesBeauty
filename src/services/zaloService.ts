import { formatDateVN, formatVND, normalizePhone } from '../utils/format.ts';

export interface ZaloReminderParams {
  spaName: string;
  customerName: string;
  phone: string;
  serviceName: string;
  remainingSessions?: number;
  dueDate?: string;
  timeSlot?: string;
}

function getShortName(fullName: string): string {
  return fullName.trim().split(' ').slice(-1)[0] || fullName;
}

export function buildZaloMessage(params: ZaloReminderParams): string {
  const shortName = getShortName(params.customerName);
  const dateText = params.dueDate ? formatDateVN(params.dueDate) : 'sắp tới';
  const sessionInfo =
    typeof params.remainingSessions === 'number'
      ? ` (còn ${params.remainingSessions} buổi)`
      : '';
  const timeInfo = params.timeSlot ? ` lúc ${params.timeSlot}` : '';

  return `Chào chị ${shortName}, ${params.spaName} nhắc lịch hẹn ${params.serviceName}${sessionInfo} vào ngày ${dateText}${timeInfo}. Chị xác nhận giúp em khung giờ thuận tiện để bên em giữ chỗ chu đáo cho mình nhé!`;
}

export function zaloFeedback(copied: boolean) {
  return copied
    ? 'Đã sao chép nội dung. Vui lòng dán và gửi trong Zalo.'
    : 'Không sao chép được. Vui lòng nhập và gửi tin trong Zalo.';
}

export async function openZaloWithMessage(
  phone: string,
  message: string
): Promise<boolean> {
  // Mở Zalo ĐỒNG BỘ ngay trong cử chỉ bấm của người dùng (trước mọi await)
  // để Safari iOS không chặn popup.
  const cleanPhone = normalizePhone(phone);
  if (!cleanPhone) throw new Error('Khách chưa có số điện thoại để liên hệ Zalo.');
  const zaloUrl = `https://zalo.me/${cleanPhone}`;
  try {
    window.open(zaloUrl, '_blank', 'noopener,noreferrer');
  } catch {
    // ignore — vẫn thử copy tin nhắn
  }

  let copied = false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(message);
      copied = true;
    }
  } catch {
    copied = false;
  }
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
  const shortName = getShortName(params.customerName);
  const message = `Chúc mừng sinh nhật chị ${shortName}! ${params.spaName} kính chúc chị luôn rạng rỡ, trẻ đẹp và hạnh phúc. Nhân dịp đặc biệt này, bên em gửi tặng chị ưu đãi chăm sóc da tháng sinh nhật — chị nhắn em để đặt lịch nhé!`;
  return openZaloWithMessage(params.phone, message);
}

export async function openZaloWithRenewal(params: {
  spaName: string;
  customerName: string;
  phone: string;
  serviceName: string;
  remainingSessions: number;
}): Promise<boolean> {
  const shortName = getShortName(params.customerName);
  const message = `Chào chị ${shortName}, gói ${params.serviceName} của chị tại ${params.spaName} hiện chỉ còn ${params.remainingSessions} buổi. Bên em đang có ưu đãi gia hạn dành riêng cho khách thân thiết để chị duy trì hiệu quả đẹp đều, chị nhắn em tư vấn thêm nhé!`;
  return openZaloWithMessage(params.phone, message);
}

export async function openZaloWithWinback(params: {
  spaName: string;
  customerName: string;
  phone: string;
}): Promise<boolean> {
  const shortName = getShortName(params.customerName);
  const message = `Chào chị ${shortName}, lâu rồi chưa thấy chị ghé ${params.spaName} chăm sóc. Dạo này chị ổn chứ ạ? Cuối tuần này chị thu xếp ghé em thư giãn nhé, bên em có ưu đãi riêng tặng chị quay lại ạ!`;
  return openZaloWithMessage(params.phone, message);
}

export async function openZaloWithDebtReminder(params: {
  spaName: string;
  customerName: string;
  phone: string;
  totalDebt: number;
  items?: { serviceName: string; debt: number }[];
}): Promise<boolean> {
  const shortName = getShortName(params.customerName);
  const detailText =
    params.items && params.items.length > 1
      ? ` (${params.items.map((i) => `${i.serviceName}: ${formatVND(i.debt)}`).join(', ')})`
      : params.items && params.items.length === 1
        ? ` cho gói ${params.items[0].serviceName}`
        : '';
  const message = `Chào chị ${shortName}, ${params.spaName} xin gửi thông tin đối chiếu công nợ hiện tại của chị${detailText} là ${formatVND(params.totalDebt)}. Khi nào thuận tiện chị thanh toán giúp em nhé. Em cảm ơn chị nhiều ạ!`;
  return openZaloWithMessage(params.phone, message);
}
