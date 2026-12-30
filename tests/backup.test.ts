import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseBackup } from '../src/utils/backup.ts';

const day = '2026-12-28';
const pay = { id: 't', amount: 50, method: 'cash', paidAt: day };
const sample = {
  version: 4, exportedAt: day + 'T01:00:00Z',
  settings: { spaName: 'Demo', spaPhone: '', spaZaloPhone: '' },
  customers: [{ id: 'c', createdAt:day, updatedAt:day, fullName: 'Test', phone: '', skinConditions: [],
    skinPhotos: [{ id: 'pic', takenAt: day, dataUrl: 'data:image/jpeg;base64,YQ==' }] }],
  packages: [{ id: 'p', customerId: 'c', serviceName: 'A', purchasedAt: day,
    totalSessions: 2, usedSessions: 1, status: 'active', totalPrice: 100, paidAmount: 50, cycleDays: 7 }],
  sessionLogs: [{ id: 'l', createdAt:day, packageId: 'p', customerId: 'c', sessionNumber: 1, date: day }],
  payments: [{ ...pay, packageId: 'p', customerId: 'c' }, { ...pay, id: 'q', type: 'product' },
    { ...pay, id: 'old', packageId: 'removed', orphaned: true }],
  appointments: [{id:'a', createdAt:day, updatedAt:day, title:'A', date:day, time:'09:00', durationMinutes:60, status:'completed', checkinLogId:'l'}],
};
const parse = (fields = {}) => parseBackup(JSON.stringify({ ...sample, ...fields }));

test('v4 giữ ảnh, phiếu bán lẻ và phiếu lịch sử khi thiếu danh mục', () => {
  assert.deepEqual(parse(), { ...sample, services: [] });
  assert.deepEqual(parse({services: [], products: []}).products, []);
});
test('chặn file hỏng, thiếu bảng bắt buộc, trùng ID và sai liên kết trước khi ghi', () => {
  assert.throws(() => parseBackup('{'));
  for (const fields of [
    { version: 5 }, { packages: null }, { services: {} }, { products: null },
    { customers: [...sample.customers, ...sample.customers] },
    { customers: [{ ...sample.customers[0], skinPhotos: [{}] }] },
    { packages: [{...sample.packages[0], paidAmount:101}] },
    { payments: [{...pay, id:'a/b'}] }, { payments: [{...pay, amount:-1}] },
    { payments: [{...pay, paidAt:'2026-02-31'}] },
    { payments: [{...pay, packageId:'gone', customerId:'c'}] },
    { sessionLogs: [{...sample.sessionLogs[0], customerId:'other'}] },
    { appointments: [{...sample.appointments[0], checkinLogId:'gone'}] },
    { services: [{id:'s', isPublished:'false'}] },
  ]) assert.throws(() => parse(fields), /không hợp lệ/);
});
test('nhập gộp không dọn danh mục ngoài file', () => {
  const source = readFileSync('src/store/AppContext.tsx', 'utf8');
  const flow = source.slice(source.indexOf('const importData ='), source.indexOf('await loadCore()', source.indexOf('const importData =')));
  assert.doesNotMatch(flow, /cleanupPublicCatalog/);
  const repo = readFileSync('src/services/repository/cloudRepository.ts', 'utf8');
  const merge = repo.slice(repo.indexOf('async importAll('));
  assert.doesNotMatch(merge, /cleanupPublicCatalog/);
  assert.match(merge, /this.saveService/);
  assert.match(merge, /this.saveProduct/);
});
