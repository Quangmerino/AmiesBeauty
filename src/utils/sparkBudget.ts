import type { ExportDataPayload } from '../types/models';

// Ước tính cục bộ, bộ đếm không phát sinh thao tác Firestore.
export const limits = { reads: 40000, writes: 16000, deletes: 16000, bytes: 8 * 1024 ** 3 };
type Cost = Partial<typeof limits>;
const key = 'amies.firestore.usage.v1';
const pacific = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit',
});
const labels = { reads: 'đọc', writes: 'ghi', deletes: 'xóa', bytes: 'tải dữ liệu' };
type Usage = typeof limits & { day: string };
let memory: Usage | undefined;
let pendingReads = 0;

export function usage(now = new Date()): Usage {
  const day = pacific.format(now);
  const result = { day, reads: 0, writes: 0, deletes: 0, bytes: 0 };
  const count = (n: number) => Number.isSafeInteger(n) && n > 0 ? n : 0;
  function merge(saved?: Usage) {
    if (!saved || typeof saved.day !== 'string') return;
    if (saved.day === day) {
      for (const field of ['reads', 'writes', 'deletes'] as const) {
        result[field] = Math.max(result[field], count(saved[field]));
      }
    }
    if (saved.day.slice(0, 7) === day.slice(0, 7)) {
      result.bytes = Math.max(result.bytes, count(saved.bytes));
    }
  }
  merge(memory);
  try { merge(JSON.parse(window.localStorage.getItem(key) || '{}')); } catch { /* Dùng bộ nhớ phiên */ }
  return result;
}

export function availableReads() {
  return Math.max(0, limits.reads - usage().reads - pendingReads);
}

// Giữ chỗ cho truy vấn phân trang cả khi có giao dịch chạy đồng thời.
export function reserveReads(count: number) {
  ensureBudget({ reads: count });
  pendingReads += count;
  return () => { pendingReads -= count; };
}

export function ensureBudget(cost: Cost) {
  const current = usage();
  for (const field of Object.keys(limits) as (keyof typeof limits)[]) {
    const delta = cost[field] ?? 0;
    if (delta > 0 && current[field] + delta + (field === 'reads' ? pendingReads : 0) > limits[field]) {
      throw new Error('Đã chạm ngưỡng dự phòng ' + labels[field] +
        ' trên trình duyệt này. Kiểm tra Firestore Usage và đợi kỳ mới trước khi thử lại.');
    }
  }
  return current;
}

export function charge(cost: Cost) {
  const current = ensureBudget(cost);
  for (const field of Object.keys(limits) as (keyof typeof limits)[]) current[field] += cost[field] ?? 0;
  memory = current;
  try { window.localStorage.setItem(key, JSON.stringify(current)); } catch { /* Chỉ đếm trong phiên */ }
}

export function importCost(data: ExportDataPayload) {
  const catalog = [...(data.services ?? []), ...(data.products ?? [])];
  const published = catalog.filter(item => item.isPublished).length;
  const photos = data.customers.reduce((n, c) => n + (c.skinPhotos?.length ?? 0), 0);
  const writes = 2 + data.customers.length + photos + data.packages.length + data.sessionLogs.length +
    data.payments.length + (data.expenses?.length ?? 0) + (data.appointments?.length ?? 0) +
    catalog.length + published;
  return { writes, deletes: catalog.length - published };
}
