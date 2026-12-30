import type { SpaAppointment } from '../types/models';

function minutes(time: string) {
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
}

// Dùng mốc ngày ISO để so sánh giờ địa phương qua nửa đêm.
function start(date: string, time: string) {
  return Date.parse(date) / 60000 + minutes(time);
}

export function appointmentEnd(a: SpaAppointment) {
  const end = minutes(a.time) + (a.durationMinutes || 60);
  const hour = String(Math.floor(end / 60) % 24).padStart(2, '0');
  return hour + ':' + String(end % 60).padStart(2, '0') + (end >= 1440 ? ' (+1 ngày)' : '');
}

export function isOverdueAppointment(a: SpaAppointment, today: string, clockMinutes: number) {
  return a.status === 'planned' &&
    start(today, '00:00') + clockMinutes >= start(a.date, a.time) + (a.durationMinutes || 60);
}

export function conflictFinder(
  appointments: SpaAppointment[], date: string, duration: number, technician: string, editingId?: string
) {
  const tech = technician.trim().toLowerCase();
  const day = start(date, '00:00');
  const candidates: { a: SpaAppointment; from: number; to: number }[] = [];
  for (const a of appointments) {
    if (a.status !== 'planned' || a.id === editingId) continue;
    const other = a.technicianName?.trim().toLowerCase();
    if (tech && other && tech !== other) continue;
    const from = start(a.date, a.time) - day;
    const to = from + (a.durationMinutes || 60);
    if (to > 0 && from < 1440 + duration) candidates.push({ a, from, to });
  }
  return (time: string) => {
    const from = minutes(time);
    return candidates.filter(slot => from < slot.to && slot.from < from + duration).map(slot => slot.a);
  };
}
