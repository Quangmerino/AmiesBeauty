import type { ExportDataPayload } from '../types/models';

function requireValid(ok: unknown, field: string): asserts ok {
  if (!ok) throw new Error('Bản sao lưu không hợp lệ tại ' + field + '.');
}

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown): value is string {
  return typeof value === 'string' && !!value.trim();
}

function integer(value: unknown, min = 0): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min;
}

function date(value: unknown) {
  if (!text(value) || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().startsWith(value);
}

function rows(input: unknown, label: string) {
  requireValid(Array.isArray(input), label);
  const ids = new Set<string>();
  for (const [i, row] of input.entries()) {
    const id: unknown = object(row) && row.id;
    requireValid(text(id) && !id.includes('/') && !/^(__.*__|\.{1,2})$/.test(id) &&
      new TextEncoder().encode(id).length <= 1500 && !ids.has(id), label + ' #' + (i + 1));
    ids.add(id);
  }
  return ids;
}

// Chỉ nhập bản xuất đầy đủ v4. Danh mục ngoài file được giữ nguyên.
export function parseBackup(raw: string): ExportDataPayload {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error('File không phải JSON hợp lệ.');
  }
  requireValid(object(data) && data.version === 4, 'phiên bản (cần v4)');
  requireValid(text(data.exportedAt) && Number.isFinite(Date.parse(data.exportedAt)), 'ngày xuất');
  requireValid(object(data.settings) && text(data.settings.spaName) &&
    typeof data.settings.spaPhone === 'string' && typeof data.settings.spaZaloPhone === 'string', 'cài đặt');
  const customers = rows(data.customers, 'khách hàng');
  rows(data.packages, 'gói');
  rows(data.sessionLogs, 'buổi');
  rows(data.payments, 'phiếu thu');
  for (const key of ['services', 'products', 'expenses', 'appointments']) {
    if (key in data) rows(data[key], key);
  }
  if ('technicians' in data.settings) rows(data.settings.technicians, 'KTV');
  const p = { ...data, services: data.services ?? [] } as unknown as ExportDataPayload;
  for (const tech of p.settings.technicians ?? []) {
    requireValid(text(tech.name) && typeof tech.active === 'boolean', 'KTV ' + tech.id);
  }
  for (const c of p.customers) {
    requireValid(text(c.createdAt) && text(c.updatedAt) && text(c.fullName) && typeof c.phone === 'string' && Array.isArray(c.skinConditions) &&
      c.skinConditions.every(x => typeof x === 'string'), 'khách ' + c.id);
    if (c.skinPhotos !== undefined) rows(c.skinPhotos, 'ảnh khách ' + c.id);
    for (const photo of c.skinPhotos ?? []) {
      requireValid(text(photo.dataUrl) && photo.dataUrl.startsWith('data:image/') &&
        date(photo.takenAt), 'ảnh ' + photo.id);
    }
  }
  const packages = new Map(p.packages.map(pkg => [pkg.id, pkg]));
  for (const pkg of p.packages) {
    requireValid(customers.has(pkg.customerId) && text(pkg.serviceName) && date(pkg.purchasedAt) &&
      integer(pkg.cycleDays) && integer(pkg.totalSessions, 1) && integer(pkg.usedSessions) &&
      pkg.usedSessions <= pkg.totalSessions && integer(pkg.totalPrice) && integer(pkg.paidAmount) &&
      pkg.paidAmount <= pkg.totalPrice && ['active', 'completed', 'paused'].includes(pkg.status), 'gói ' + pkg.id);
  }
  for (const log of p.sessionLogs) {
    const pkg = packages.get(log.packageId);
    requireValid(text(log.createdAt) && pkg && pkg.customerId === log.customerId && date(log.date) &&
      integer(log.sessionNumber, 1) && log.sessionNumber <= pkg.usedSessions, 'buổi ' + log.id);
  }
  for (const pay of p.payments) {
    requireValid(integer(pay.amount, 1) && date(pay.paidAt) && ['cash', 'transfer'].includes(pay.method) &&
      (pay.orphaned === undefined || typeof pay.orphaned === 'boolean'), 'phiếu ' + pay.id);
    if (pay.orphaned) continue;
    if (pay.customerId != null) requireValid(customers.has(pay.customerId), 'khách của phiếu ' + pay.id);
    if (pay.packageId != null || pay.type === 'package') {
      const pkg = pay.packageId && packages.get(pay.packageId);
      requireValid(pkg && pkg.customerId === pay.customerId, 'gói của phiếu ' + pay.id);
    }
  }
  for (const row of p.expenses ?? []) {
    requireValid(text(row.title) && date(row.date) && integer(row.amount, 1), 'chi ' + row.id);
  }
  const logs = new Map(p.sessionLogs.map(log => [log.id, log]));
  for (const a of p.appointments ?? []) {
    const log = a.checkinLogId ? logs.get(a.checkinLogId) : undefined;
    requireValid(!a.checkinLogId || (log && (!a.customerId || log.customerId === a.customerId) &&
      (!a.packageId || log.packageId === a.packageId)), 'liên kết buổi của lịch ' + a.id);
    requireValid(text(a.updatedAt) && text(a.createdAt) && text(a.title) && date(a.date) && /^([01]\d|2[0-3]):[0-5]\d$/.test(a.time) &&
      integer(a.durationMinutes, 1) && ['planned', 'completed', 'cancelled'].includes(a.status) &&
      (a.customerId == null || customers.has(a.customerId)) &&
      (a.packageId == null || (packages.has(a.packageId) &&
        (!a.customerId || packages.get(a.packageId)?.customerId === a.customerId))), 'lịch ' + a.id);
  }
  for (const s of p.services) {
    requireValid(text(s.name) && text(s.category) && integer(s.defaultPrice) &&
      integer(s.defaultSessions, 1) && integer(s.defaultCycleDays) && integer(s.durationMinutes, 1) &&
      (s.isPublished === undefined || typeof s.isPublished === 'boolean') &&
      (s.publicOffers === undefined || (Array.isArray(s.publicOffers) &&
        s.publicOffers.every(o => o && text(o.label) && integer(o.price) && integer(o.sessions, 1)))), 'dịch vụ ' + s.id);
  }
  for (const item of p.products ?? []) {
    requireValid(text(item.updatedAt) && text(item.name) && integer(item.price) && typeof item.isPublished === 'boolean',
      'sản phẩm ' + item.id);
  }
  return p;
}
