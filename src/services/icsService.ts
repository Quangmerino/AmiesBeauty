import { normalizeVietnamese } from '../utils/format';

export interface IcsEventParams {
  uid: string;
  title: string;
  description: string;
  location?: string;
  date: string; // YYYY-MM-DD
  timeSlot?: string; // HH:mm
  durationMinutes?: number;
}

/** Kết quả mở lịch: shared = đã mở bảng chia sẻ (iOS), downloaded = đã tải file, cancelled = người dùng hủy */
export type IcsResult = 'shared' | 'downloaded' | 'cancelled' | 'error';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Giờ địa phương của thiết bị → chuỗi UTC dạng YYYYMMDDTHHMMSSZ (không cần TZID) */
function toIcsUtcDateTime(date: string, timeSlot = '09:00', addMinutes = 0): string {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = timeSlot.split(':').map(Number);
  const dt = new Date(
    Number.isFinite(y) ? y : new Date().getFullYear(),
    (Number.isFinite(m) && m ? m : 1) - 1,
    Number.isFinite(d) && d ? d : 1,
    Number.isFinite(hh) ? hh : 9,
    Number.isFinite(mm) ? mm : 0,
    0
  );
  if (addMinutes) dt.setTime(dt.getTime() + addMinutes * 60_000);
  return (
    `${dt.getUTCFullYear()}${pad2(dt.getUTCMonth() + 1)}${pad2(dt.getUTCDate())}` +
    `T${pad2(dt.getUTCHours())}${pad2(dt.getUTCMinutes())}${pad2(dt.getUTCSeconds())}Z`
  );
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

/** Số byte UTF-8 của chuỗi */
function byteLength(s: string): number {
  let n = 0;
  for (const ch of s) {
    const cp = ch.codePointAt(0) ?? 0;
    n += cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
  }
  return n;
}

/** Gấp dòng > 75 octet (RFC 5545) — không cắt giữa ký tự UTF-8 nhiều byte */
function foldLine(line: string): string {
  if (byteLength(line) <= 75) return line;
  const parts: string[] = [];
  let current = '';
  let currentBytes = 0;
  let limit = 75; // dòng đầu 75 octet, dòng tiếp theo có 1 dấu cách đầu → 74 octet nội dung
  for (const ch of Array.from(line)) {
    const b = byteLength(ch);
    if (currentBytes + b > limit) {
      parts.push(current);
      current = '';
      currentBytes = 0;
      limit = 74;
    }
    current += ch;
    currentBytes += b;
  }
  if (current) parts.push(current);
  return parts.join('\r\n ');
}

function slugify(text: string): string {
  return (
    normalizeVietnamese(text)
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'lich-hen'
  );
}

export function buildIcsContent(params: IcsEventParams): string {
  const time = params.timeSlot || '09:00';
  const start = toIcsUtcDateTime(params.date, time, 0);
  const end = toIcsUtcDateTime(params.date, time, params.durationMinutes || 60);
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const sequence = Math.floor(Date.now() / 1000);

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Amies Spa & Beauty//Appointment Reminder//VI',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${params.uid}@amies-spa`,
    `SEQUENCE:${sequence}`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${escapeIcsText(params.title)}`,
    `DESCRIPTION:${escapeIcsText(params.description)}`,
    params.location ? `LOCATION:${escapeIcsText(params.location)}` : '',
    'BEGIN:VALARM',
    'TRIGGER:-PT15M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText('Nhắc lịch Amies Spa & Beauty trước 15 phút')}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter(Boolean);

  return lines.map(foldLine).join('\r\n') + '\r\n';
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // iOS cần thời gian để mở file trước khi thu hồi URL
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/**
 * Mở sự kiện lịch: ưu tiên bảng chia sẻ (navigator.share với file — hoạt động tốt trên PWA iPhone),
 * nếu không hỗ trợ thì tải file .ics.
 * Phải gọi trực tiếp trong sự kiện bấm (không await gì trước đó).
 */
export async function downloadIcsEvent(params: IcsEventParams): Promise<IcsResult> {
  try {
    const content = buildIcsContent(params);
    const hhmm = (params.timeSlot || '09:00').replace(':', '');
    const filename = `amies-${params.date}-${hhmm}-${slugify(params.title)}.ics`;
    const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });

    if (typeof File !== 'undefined' && typeof navigator !== 'undefined' && navigator.share) {
      try {
        const file = new File([blob], filename, { type: 'text/calendar' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: params.title });
          return 'shared';
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled';
        // lỗi khác → thử tải file
      }
    }

    triggerDownload(blob, filename);
    return 'downloaded';
  } catch {
    return 'error';
  }
}
