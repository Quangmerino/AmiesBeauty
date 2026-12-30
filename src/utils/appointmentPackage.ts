import type { Customer, CustomerPackage, SpaAppointment } from '../types/models';
import { normalizePhone, normalizeVietnamese } from './format.ts';

export function isUsablePackage(p: CustomerPackage) {
  return p.kind !== 'debt' && p.status === 'active' && p.usedSessions < p.totalSessions;
}

export function matchPackage(
  appointment: Pick<SpaAppointment, 'customerId' | 'customerPhone' | 'packageId' | 'serviceName'>,
  customers: Customer[], packages: CustomerPackage[]
): { pkg?: CustomerPackage; warning?: string } {
  const phone = normalizePhone(appointment.customerPhone || '');
  let owner = appointment.customerId;
  if (!owner && phone) {
    const matches = customers.filter(c => normalizePhone(c.phone) === phone);
    if (matches.length > 1) return { warning: 'Số điện thoại dùng chung. Chọn đúng hồ sơ để trừ buổi.' };
    owner = matches[0]?.id;
  }
  if (!owner || !customers.some(c => c.id === owner)) return {};
  const candidates = packages.filter(p => p.customerId === owner && isUsablePackage(p));
  if (appointment.packageId) {
    const pkg = candidates.find(p => p.id === appointment.packageId);
    return pkg ? { pkg } : { warning: 'Gói đã chọn không còn khả dụng cho khách này.' };
  }
  const name = normalizeVietnamese(appointment.serviceName || '');
  const eligible = name ? candidates.filter(p => normalizeVietnamese(p.serviceName) === name) : candidates;
  if (eligible.length > 1) return { warning: 'Có nhiều gói phù hợp. Chọn đúng gói để trừ buổi.' };
  return { pkg: eligible[0] };
}
