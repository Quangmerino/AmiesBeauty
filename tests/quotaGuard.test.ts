import test from 'node:test';
import assert from 'node:assert/strict';
import * as budget from '../src/utils/sparkBudget.ts';

test('bộ nhớ đầy không được làm lùi số đã dùng, kể cả khi tab khác cập nhật', () => {
  const saved = {...budget.usage(), reads:10};
  globalThis.window = {localStorage:{
    getItem:()=>JSON.stringify(saved),
    setItem:()=>{throw Error('full')}
  }};
  try {
    budget.charge({reads:3, writes:1});
    assert.equal(budget.usage().reads,13);
    saved.reads=15;
    budget.charge({reads:1});
    assert.equal(budget.usage().reads,16);
    assert.equal(budget.usage().writes,1);
  } finally { delete globalThis.window; }
});

test('giữ chỗ trang đang tải, giao dịch song song không dùng trùng hạn mức', () => {
  const free = budget.limits.reads - budget.usage().reads;
  const release = budget.reserveReads(free - 1);
  try {
    assert.throws(()=>budget.charge({reads:2}), /ngưỡng/);
    budget.charge({reads:1});
    assert.equal(budget.availableReads(),0);
  } finally { release(); }
  assert.equal(budget.availableReads(),free-1);
});
