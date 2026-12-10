import type { Booking, Customer, CustomerPackage } from '../types/models';
import { diffDaysFromToday } from '../utils/format';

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
}

export function buildReminders(
  customers: Customer[],
  packages: CustomerPackage[],
  bookings: Booking[]
): ReminderItem[] {
  const customerMap = new Map<string, Customer>(customers.map((c) => [c.id, c]));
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
    });
  }

  return items.sort((a, b) => a.daysDiff - b.daysDiff);
}
