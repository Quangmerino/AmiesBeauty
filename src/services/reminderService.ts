import type { Booking, Customer, CustomerPackage } from '../types/models';
import { diffDaysFromToday, todayISO } from '../utils/format';

export type ReminderGroup = 'overdue' | 'today' | 'upcoming';

export interface ReminderItem {
  id: string;
  group: ReminderGroup;
  daysDiff: number; // < 0: overdue, 0: today, 1..3: upcoming
  dueDate: string;
  customer: Customer;
  pkg: CustomerPackage;
  remainingSessions: number;
  hasConfirmedBookingOnDueDate: boolean;
  remindedToday: boolean;
}

export interface BirthdayItem {
  customer: Customer;
  daysUntil: number; // 0 = today, 1..14 = upcoming
  dayMonthLabel: string;
}

export function buildReminders(
  customers: Customer[],
  packages: CustomerPackage[],
  bookings: Booking[]
): ReminderItem[] {
  const customerMap = new Map<string, Customer>(customers.map((c) => [c.id, c]));
  const today = todayISO();
  const items: ReminderItem[] = [];

  for (const pkg of packages) {
    if (pkg.status !== 'active' || !pkg.nextDueDate) continue;
    const remaining = Math.max(0, pkg.totalSessions - pkg.usedSessions);
    if (remaining <= 0) continue;

    const customer = customerMap.get(pkg.customerId);
    if (!customer) continue;

    const daysDiff = diffDaysFromToday(pkg.nextDueDate);
    if (daysDiff > 3) continue;

    let group: ReminderGroup = 'today';
    if (daysDiff < 0) group = 'overdue';
    else if (daysDiff === 0) group = 'today';
    else group = 'upcoming';

    const hasConfirmedBookingOnDueDate = bookings.some(
      (b) =>
        b.date === pkg.nextDueDate &&
        (b.customerId === customer.id || b.customerPhone === customer.phone) &&
        (b.status === 'confirmed' || b.status === 'pending')
    );

    items.push({
      id: `${pkg.id}_${pkg.nextDueDate}`,
      group,
      daysDiff,
      dueDate: pkg.nextDueDate,
      customer,
      pkg,
      remainingSessions: remaining,
      hasConfirmedBookingOnDueDate,
      remindedToday: pkg.lastRemindedAt === today,
    });
  }

  return items.sort((a, b) => a.daysDiff - b.daysDiff);
}

export function buildBirthdayReminders(
  customers: Customer[],
  withinDays = 14
): BirthdayItem[] {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const items: BirthdayItem[] = [];

  for (const customer of customers) {
    if (!customer.birthday) continue;
    const parts = customer.birthday.split('-').map(Number);
    if (parts.length < 3 || !parts[1] || !parts[2]) continue;
    const month = parts[1] - 1;
    const day = parts[2];

    let nextBday = new Date(todayStart.getFullYear(), month, day);
    if (nextBday < todayStart) {
      nextBday = new Date(todayStart.getFullYear() + 1, month, day);
    }

    const diffMs = nextBday.getTime() - todayStart.getTime();
    const daysUntil = Math.round(diffMs / (1000 * 60 * 60 * 24));
    if (daysUntil >= 0 && daysUntil <= withinDays) {
      items.push({
        customer,
        daysUntil,
        dayMonthLabel: `${String(day).padStart(2, '0')}/${String(month + 1).padStart(2, '0')}`,
      });
    }
  }

  return items.sort((a, b) => a.daysUntil - b.daysUntil);
}
