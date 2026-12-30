import type { Customer, CustomerPackage } from '../types/models';
import { getEffectiveCustomerServices, normalizePhone, normalizeVietnamese } from './format.ts';

export function customerRows(customers: Customer[], packages: CustomerPackage[], today: string) {
  const grouped = new Map<string, CustomerPackage[]>();
  for (const pkg of packages) {
    const list = grouped.get(pkg.customerId);
    if (list) list.push(pkg);
    else grouped.set(pkg.customerId, [pkg]);
  }
  return customers.map(customer => {
    const all = grouped.get(customer.id) ?? [];
    const active = all.filter(p =>
      p.kind !== 'debt' && p.status === 'active' && p.totalSessions > p.usedSessions
    );
    const indebtedPkgs = all.filter(p => p.totalPrice > p.paidAmount);
    return {
      customer,
      services: getEffectiveCustomerServices(customer),
      activeCount: active.length,
      indebtedPkgs,
      totalDebt: indebtedPkgs.reduce((sum, p) => sum + p.totalPrice - p.paidAmount, 0),
      hasLowSession: active.some(p => p.totalSessions - p.usedSessions <= 2),
      hasOverdue: active.some(p => p.nextDueDate && p.nextDueDate < today),
    };
  });
}

export function customerMatcher(query: string) {
  const text = normalizeVietnamese(query).replace(/\s+/g, ' ');
  const phone = /^[+()\d.\s-]+$/.test(text) ? normalizePhone(text) : '';
  return (customer: Customer) => !text ||
    normalizeVietnamese(customer.fullName).replace(/\s+/g, ' ').includes(text) ||
    (!!phone && normalizePhone(customer.phone).includes(phone)) ||
    customer.skinConditions.some(tag => normalizeVietnamese(tag).includes(text));
}
