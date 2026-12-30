import test from 'node:test';
import assert from 'node:assert/strict';
import { loadHistoryOnce } from '../src/utils/financeQueue.ts';

test('đổi kỳ liên tiếp chỉ đọc một lần cho mỗi phạm vi cần mở rộng', async () => {
  const pending = {current:null};
  const reads = [];
  let loaded = 0;
  const request = rank => loadHistoryOnce(pending,()=>loaded>=rank,async()=>{
    reads.push(rank);
    await Promise.resolve();
    loaded=rank;
  });
  await Promise.all([1,2,2,3,2,3].map(request));
  await request(1);
  assert.deepEqual(reads,[1,2,3]);
  assert.equal(pending.current,null);
});
test('hết ngân sách không tự thử lại, giải phóng hàng đợi',async()=>{
  const pending = {current:null};
  let reads = 0;
  const request = () => loadHistoryOnce(pending,()=>false,async()=>{ reads++; throw Error('quota'); });
  const results = await Promise.allSettled([request(),request()]);
  assert.deepEqual(results.map(r=>r.status),['rejected','rejected']);
  assert.equal(reads,1);
  assert.equal(pending.current,null);
});
