export interface IcsEventParams {
  uid: string;
  title: string;
  description: string;
  location?: string;
  date: string;      // YYYY-MM-DD
  timeSlot?: string; // HH:mm
  durationMinutes?: number;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toIcsLocalDateTime(date: string, timeSlot = '09:00', addMinutes = 0): string {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = timeSlot.split(':').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1, hh || 9, mm || 0, 0);
  if (addMinutes) {
    dt.setMinutes(dt.getMinutes() + addMinutes);
  }
  return `${dt.getFullYear()}${pad2(dt.getMonth() + 1)}${pad2(dt.getDate())}T${pad2(dt.getHours())}${pad2(dt.getMinutes())}00`;
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function downloadIcsEvent(params: IcsEventParams): void {
  const start = toIcsLocalDateTime(params.date, params.timeSlot || '09:00', 0);
  const end = toIcsLocalDateTime(
    params.date,
    params.timeSlot || '09:00',
    params.durationMinutes ?? 60
  );
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Amies Spa & Beauty//Booking Reminder//VI',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${params.uid}@amies-spa`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${escapeIcsText(params.title)}`,
    `DESCRIPTION:${escapeIcsText(params.description)}`,
    params.location ? `LOCATION:${escapeIcsText(params.location)}` : '',
    'BEGIN:VALARM',
    'TRIGGER:-PT1H',
    'ACTION:DISPLAY',
    'DESCRIPTION:Nhắc lịch Amies Spa & Beauty trước 1 giờ',
    'END:VALARM',
    'BEGIN:VALARM',
    'TRIGGER:-P1D',
    'ACTION:DISPLAY',
    'DESCRIPTION:Nhắc lịch Amies Spa & Beauty trước 1 ngày',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter(Boolean);

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `amies-spa-${params.date}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
