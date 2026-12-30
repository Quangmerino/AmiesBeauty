import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDebtRecords, createEmptyDebtDraft, validateDebtDraft } from '../src/utils/debt.ts';
import { customerWrites, packageWrites } from '../src/utils/customerWrites.ts';

const date='2026-12-28';
const customer={id:'c',fullName:'Test'};
const draft={...createEmptyDebtDraft(date),title:'Demo',totalPrice:100000};
test('khách mới ghi nợ có hoặc không trả trước, chỉ lưu một lần',()=>{
  for (const paidAmount of [0,30000]) {
    const debt=buildDebtRecords(customer.id,{...draft,paidAmount},[],[]);
    const action={kind:'package_or_debt',...debt,paidAmount};
    const plan=customerWrites(customer,action);
    assert.equal(plan.ops.length,paidAmount?3:2);
    assert.equal(plan.createdPayment?.amount??0,paidAmount);
    assert.equal(debt.remainingDebt,100000-paidAmount);
    assert.equal(plan.createdLog,null);
  }
});
test('ghi nợ khách cũ không ghi đè hồ sơ và không chấp nhận trả đủ',()=>{
  const {pkg,initialPayment}=buildDebtRecords(customer.id,{...draft,paidAmount:50000},[],[]);
  const plan=packageWrites(pkg,customer.fullName,[],initialPayment);
  assert.deepEqual(plan.ops.map(op=>op.path[0]),['packages','payments']);
  assert.equal(plan.createdPayment.packageId,pkg.id);
  assert.ok(validateDebtDraft({...draft,paidAmount:100000},date));
});
