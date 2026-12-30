import { compressImageFile } from '../src/utils/image.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { charge, usage, ensureBudget, importCost, limits } from '../src/utils/sparkBudget.ts';

test('ngày theo giờ Thái Bình Dương kể cả đổi giờ mùa hè', () => {
  assert.equal(usage(new Date('2026-06-01T06:59:59Z')).day,'2026-05-31');
  assert.equal(usage(new Date('2026-06-01T07:00:00Z')).day,'2026-06-01');
  assert.equal(usage(new Date('2026-12-01T07:59:59Z')).day,'2026-11-30');
  assert.equal(usage(new Date('2026-12-01T08:00:00Z')).day,'2026-12-01');
});
test('ước tính đúng cả ảnh, bản công khai và thao tác ẩn', () => {
  const backup = {customers:[{skinPhotos:[{},{}]}],packages:[{}],sessionLogs:[{}],
    payments:[{}],expenses:[{}],appointments:[{}],services:[{isPublished:true}],products:[{isPublished:false}]};
  assert.deepEqual(importCost(backup),{writes:13,deletes:1});
});
test('chặn trước khi vượt từng ngưỡng và không trừ dở ngân sách', () => {
  charge({reads:limits.reads-1,writes:limits.writes,deletes:limits.deletes,bytes:limits.bytes});
  const before = usage();
  for (const cost of [{reads:2},{writes:1,reads:1},{deletes:1},{bytes:1}]) {
    assert.throws(() => charge(cost),/ngưỡng dự phòng/);
  }
  assert.deepEqual(usage(),before);
  charge({reads:1});
  assert.throws(() => ensureBudget({reads:1}), /ngưỡng/);
  const later = usage(new Date(Date.now()+86400000*32));
  assert.equal(later.bytes,0);
  assert.equal(later.reads,0);
});

test('ảnh mới giảm kích thước khi cần, từ chối ảnh quá nặng và thu hồi URL', async t => {
  const canvas = {
    width:0, height:0, getContext:() => ({fillRect(){}, drawImage(){}}),
    toDataURL:() => 'a'.repeat(canvas.width > 1000 ? 420000 : 340000),
  };
  const old = {Image:globalThis.Image,document:globalThis.document};
  globalThis.Image = class {
    width=1080;
    height=800;
    set src(value) { this.onload(); }
  };
  globalThis.document = {createElement:() => canvas};
  const revoke = t.mock.method(URL, 'revokeObjectURL');
  try {
    const file = new Blob(['test'],{type:'image/jpeg'});
    assert.equal((await compressImageFile(file)).length,340000);
    assert.ok(canvas.width < 1080);
    canvas.toDataURL = () => 'x'.repeat(420000);
    await assert.rejects(compressImageFile(file),/quá nặng/);
    assert.equal(revoke.mock.callCount(),2);
  } finally {
    Object.assign(globalThis,old);
  }
});
