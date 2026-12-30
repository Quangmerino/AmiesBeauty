import { differenceInCalendarDays, parseISO } from 'date-fns';
import type { Customer, CustomerPackage, SpaAppointment } from '../types/models';
import { normalizePhone, todayISO } from '../utils/format.ts';

export type ReminderGroup = 'overdue' | 'today' | 'upcoming';

export interface ReminderItem {
  id: string;
  group: ReminderGroup;
  daysDiff: number; // < 0: overdue, 0: today, 1..3: upcoming
  dueDate: string;
  customer: Customer;
  pkg: CustomerPackage;
  remainingSessions: number;
  appointmentScope: 'package' | 'customer' | null;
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

/** Số ngày từ `today` tới `dateStr` (âm = đã qua) — không phụ thuộc đồng hồ máy */
function diffDays(dateStr: string, today: string): number {
  return differenceInCalendarDays(parseISO(dateStr), parseISO(today));
}

/** Gói đang tạm ẩn nhắc ("Hẹn lại +3 ngày") */
export function isPackageSnoozed(pkg: CustomerPackage, today: string = todayISO()): boolean {
  return Boolean(pkg.snoozedUntil && pkg.snoozedUntil > today);
}

export function buildReminders(
  customers: Customer[],
  packages: CustomerPackage[],
  appointments: SpaAppointment[],
  today: string = todayISO()
): ReminderItem[] {
  const customerMap = new Map<string, Customer>(customers.map((c) => [c.id, c]));
  const packageOwners = new Map(packages.map(p => [p.id, p.customerId]));
  const uniquePhones = new Map<string, string | null>();
  const bookedPackages = new Set<string>();
  const unassignedCustomers = new Set<string>();
  if (appointments.length) {
    for (const c of customers) {
      const phone = normalizePhone(c.phone);
      if (phone) uniquePhones.set(phone, uniquePhones.has(phone) ? null : c.id);
    }
  }
  for (const a of appointments) {
    if (a.status !== 'planned' || a.date < today) continue;
    if (a.packageId) {
      const owner = packageOwners.get(a.packageId);
      if (owner && (!a.customerId || owner === a.customerId)) bookedPackages.add(a.packageId);
      continue;
    }
    // Chỉ suy ra khách theo số điện thoại nếu có đúng một hồ sơ.
    const customerId = a.customerId || uniquePhones.get(normalizePhone(a.customerPhone || ''));
    if (customerId) unassignedCustomers.add(customerId);
  }
  const items: ReminderItem[] = [];

  for (const pkg of packages) {
    if (pkg.kind === 'debt') continue;
    if (pkg.status !== 'active' || !pkg.nextDueDate) continue;
    // L13: tạm ẩn tới hết ngày snoozedUntil - 1, không dựa vào việc đổi nextDueDate
    if (isPackageSnoozed(pkg, today)) continue;
    const remaining = Math.max(0, pkg.totalSessions - pkg.usedSessions);
    if (remaining <= 0) continue;

    const customer = customerMap.get(pkg.customerId);
    if (!customer) continue;

    const daysDiff = diffDays(pkg.nextDueDate, today);
    if (!Number.isFinite(daysDiff) || daysDiff > 3) continue;

    let group: ReminderGroup = 'today';
    if (daysDiff < 0) group = 'overdue';
    else if (daysDiff === 0) group = 'today';
    else group = 'upcoming';

    items.push({
      id: `${pkg.id}_${pkg.nextDueDate}`,
      group,
      daysDiff,
      dueDate: pkg.nextDueDate,
      customer,
      pkg,
      remainingSessions: remaining,
      appointmentScope: bookedPackages.has(pkg.id) ? 'package'
        : unassignedCustomers.has(customer.id) ? 'customer' : null,
      remindedToday: pkg.lastRemindedAt === today,
    });
  }

  return items.sort((a, b) => a.daysDiff - b.daysDiff);
}

/**
 * L20: Bộ đếm dùng chung cho badge tab "Tổng quan" và tiêu đề Dashboard.
 * = số gói đến hạn hôm nay hoặc quá hạn, chưa nhắc hôm nay, không đang tạm ẩn.
 */
export function countDueToday(
  customers: Customer[],
  packages: CustomerPackage[],
  today: string = todayISO()
): number {
  return reminderSummary(buildReminders(customers, packages, [], today)).due;
}

export function reminderSummary(items: ReminderItem[]) {
  const pending = items.filter(item => !item.remindedToday);
  return {
    pending,
    customers: new Set(pending.map(item => item.customer.id)).size,
    due: pending.filter(item => item.daysDiff <= 0).length,
    reminded: items.length - pending.length,
  };
}

function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

/** Ngày sinh nhật trong năm `year` (29/02 năm không nhuận → 28/02) */
function birthdayInYear(year: number, month: number, day: number): Date {
  const d = month === 1 && day === 29 && !isLeapYear(year) ? 28 : day;
  return new Date(year, month, d);
}

export function buildBirthdayReminders(
  customers: Customer[],
  withinDays = 14,
  today: string = todayISO()
): BirthdayItem[] {
  const todayStart = parseISO(today);
  const items: BirthdayItem[] = [];

  for (const customer of customers) {
    if (!customer.birthday) continue;
    const parts = customer.birthday.split('-').map(Number);
    if (parts.length < 3 || !parts[1] || !parts[2]) continue;
    const month = parts[1] - 1;
    const day = parts[2];

    let nextBday = birthdayInYear(todayStart.getFullYear(), month, day);
    if (nextBday < todayStart) {
      nextBday = birthdayInYear(todayStart.getFullYear() + 1, month, day);
    }

    const daysUntil = differenceInCalendarDays(nextBday, todayStart);
    if (daysUntil >= 0 && daysUntil <= withinDays) {
      items.push({
        customer,
        daysUntil,
        dayMonthLabel: `${String(nextBday.getDate()).padStart(2, '0')}/${String(
          nextBday.getMonth() + 1
        ).padStart(2, '0')}`,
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
    if (pkg.kind === 'debt') continue;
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
  inactiveDays = 60,
  today: string = todayISO()
): InactiveCustomerItem[] {
  // L19: gói bảo lưu (paused) vẫn tính là "đang có gói" → không đưa vào danh sách
  const customerIdsWithPackage = new Set(
    packages
      .filter((p) => p.kind !== 'debt' && (p.status === 'active' || p.status === 'paused'))
      .map((p) => p.customerId)
  );
  const items: InactiveCustomerItem[] = [];

  for (const customer of customers) {
    if (customerIdsWithPackage.has(customer.id)) continue;
    // L19: lastVisitDate → createdAt (không dùng updatedAt vì sửa hồ sơ làm khách "trẻ lại")
    const lastDate = customer.lastVisitDate || (customer.createdAt || '').slice(0, 10);
    if (!lastDate) continue;
    let daysSince: number;
    try {
      daysSince = -diffDays(lastDate, today);
    } catch {
      continue;
    }
    if (!Number.isFinite(daysSince)) continue;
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
