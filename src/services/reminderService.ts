import type { Customer, CustomerPackage, SpaAppointment } from '../types/models';
import { diffDaysFromToday, normalizePhone, todayISO } from '../utils/format';

export type ReminderGroup = 'overdue' | 'today' | 'upcoming';

export interface ReminderItem {
  id: string;
  group: ReminderGroup;
  daysDiff: number; // < 0: overdue, 0: today, 1..3: upcoming
  dueDate: string;
  customer: Customer;
  pkg: CustomerPackage;
  remainingSessions: number;
  hasPlannedAppointment: boolean;
  remindedToday: boolean;
}

export interface BirthdayItem {
  customer: Customer;
  daysUntil: number; // 0 = today, 1..14 = upcoming
  dayMonthLabel: string;
}

export interface LowSessionItem {
  customer: Customer;
  pkg: CustomerPackage;
  remainingSessions: number;
}

export interface InactiveCustomerItem {
  customer: Customer;
  daysSinceLastVisit: number;
  lastVisitDate: string;
}

export function buildReminders(
  customers: Customer[],
  packages: CustomerPackage[],
  appointments: SpaAppointment[]
): ReminderItem[] {
  const customerMap = new Map<string, Customer>(customers.map((c) => [c.id, c]));
  const today = todayISO();
  const plannedAppts = appointments.filter((a) => a.status === 'planned' && a.date >= today);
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

    const cleanPhone = normalizePhone(customer.phone);
    const hasPlannedAppointment = plannedAppts.some(
      (a) =>
        a.packageId === pkg.id ||
        a.customerId === customer.id ||
        (a.customerPhone && normalizePhone(a.customerPhone) === cleanPhone)
    );

    items.push({
      id: `${pkg.id}_${pkg.nextDueDate}`,
      group,
      daysDiff,
      dueDate: pkg.nextDueDate,
      customer,
      pkg,
      remainingSessions: remaining,
      hasPlannedAppointment,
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

export function buildLowSessionReminders(
  customers: Customer[],
  packages: CustomerPackage[]
): LowSessionItem[] {
  const customerMap = new Map(customers.map((c) => [c.id, c]));
  const items: LowSessionItem[] = [];
  for (const pkg of packages) {
    if (pkg.status !== 'active' || pkg.totalSessions <= 1) continue;
    const remaining = Math.max(0, pkg.totalSessions - pkg.usedSessions);
    if (remaining > 0 && remaining <= 2) {
      const customer = customerMap.get(pkg.customerId);
      if (customer) {
        items.push({ customer, pkg, remainingSessions: remaining });
      }
    }
  }
  return items.sort((a, b) => a.remainingSessions - b.remainingSessions);
}

export function buildInactiveCustomers(
  customers: Customer[],
  packages: CustomerPackage[],
  inactiveDays = 60
): InactiveCustomerItem[] {
  const activeCustomerIds = new Set(
    packages.filter((p) => p.status === 'active').map((p) => p.customerId)
  );
  const items: InactiveCustomerItem[] = [];

  for (const customer of customers) {
    if (activeCustomerIds.has(customer.id)) continue;
    const lastDate = customer.lastVisitDate || customer.updatedAt.slice(0, 10);
    if (!lastDate) continue;
    const daysSince = -diffDaysFromToday(lastDate);
    if (daysSince >= inactiveDays) {
      items.push({
        customer,
        daysSinceLastVisit: daysSince,
        lastVisitDate: lastDate,
      });
    }
  }

  return items.sort((a, b) => b.daysSinceLastVisit - a.daysSinceLastVisit);
}
