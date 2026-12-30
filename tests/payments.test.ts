import test from 'node:test';
import assert from 'node:assert/strict';
import { db, fixture } from './transactionFixture.ts';
import { cancelPayment, collectPayment } from '../src/services/repository/paymentTransactions.ts';

const pkg = { id: 'p', customerId: 'c', paidAmount: 0, totalPrice: 100000 };
const pay = { id: 'a', packageId: 'p', customerId: 'c', amount: 80000, note: undefined };
test('hai máy thu 80.000 cùng lúc, chỉ ghi một phiếu rồi xác nhận lại 20.000', async () => {
  const { docs, run } = fixture({'packages/p':pkg});
  const results = await Promise.allSettled(['a','b'].map(id =>
    run(tx => collectPayment(db, tx, pkg, {...pay,id}))));
  assert.equal(results.filter(x => x.status === 'fulfilled').length, 1);
  assert.match(String(results.find(x => x.status === 'rejected')?.reason), /Số dư đã thay đổi/);
  assert.equal(docs.size, 2);
  const current = docs.get('packages/p');
  assert.equal(current.paidAmount, 80000);
  await run(tx => collectPayment(db, tx, current, {...pay,id:'c',amount:20000}));
  assert.equal(docs.get('packages/p').paidAmount, 100000);
  assert.equal(docs.size, 3);
});
test('chặn số tiền sai, sai khách, trùng phiếu, gói đã xóa và số dư cũ', async () => {
  const { docs, run } = fixture({'packages/p':pkg, 'payments/old':pay});
  for (const fields of [{amount:0},{amount:-2},{amount:100001},{amount:1.5},{customerId:'x'},{id:'old'}]) {
    await assert.rejects(run(tx => collectPayment(db,tx,pkg,{...pay,...fields})));
  }
  await assert.rejects(run(tx => collectPayment(db,tx,{...pkg,id:'missing'},pay)));
  await assert.rejects(run(tx => collectPayment(db,tx,{...pkg,paidAmount:1},pay)));
  assert.equal(docs.size, 2);
  assert.deepEqual(docs.get('packages/p'),pkg);
});

test('hai máy cùng hủy một phiếu chỉ giảm tiền đã trả đúng một lần', async () => {
  const {docs, run} = fixture({'packages/p':{...pkg,paidAmount:100000},'payments/a':pay});
  const cancel = () => run(tx => cancelPayment(db, tx, pay));
  const results = await Promise.allSettled([cancel(), cancel()]);
  assert.equal(results.filter(x => x.status === 'fulfilled').length, 1);
  assert.match(String(results.find(x => x.status === 'rejected')?.reason), /đã bị xóa/);
  assert.equal(docs.get('packages/p').paidAmount, 20000);
  assert.equal(docs.has('payments/a'), false);
});
test('hủy bán lẻ và phiếu lưu lịch sử không đụng gói', async () => {
  for (const p of [{...pay, packageId:undefined}, {...pay,orphaned:true}]) {
    const {docs, run} = fixture({'packages/p':pkg,'payments/a':p});
    assert.equal(await run(tx => cancelPayment(db,tx,p)), null);
    assert.deepEqual(docs.get('packages/p'),pkg);
    assert.equal(docs.size,1);
  }
});
test('từ chối hủy phiếu đã đổi hoặc có số tiền không thể đối soát', async () => {
  const {docs, run} = fixture({'packages/p':pkg,'payments/a':pay});
  await assert.rejects(run(tx => cancelPayment(db,tx,{...pay,amount:1})), /thay đổi/);
  await assert.rejects(run(tx => cancelPayment(db,tx,pay)), /đối soát/);
  assert.equal(docs.size,2);
});
