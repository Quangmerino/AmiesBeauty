import test from 'node:test';
import assert from 'node:assert/strict';
import { customerMatcher, customerRows } from '../src/utils/customerList.ts';
const customer = {id:'a',fullName:'Đặng  Hải',phone:'+84 900 123 456',skinConditions:['Mụn ẩn']};
const pkg = {customerId:'a',status:'active',totalSessions:5,usedSessions:2,totalPrice:100,paidAmount:70,nextDueDate:'2026-12-27'};
const row = items => customerRows([customer],items,'2026-12-28')[0];
test('tìm không dấu, thẻ, số điện thoại và tránh khớp nhầm chữ xen số',()=>{
  for (const q of ['dang hai','MUN AN','0900 123-456','+84 900 123 456','']) assert.ok(customerMatcher(q)(customer));
  assert.equal(customerMatcher('Lan 1')(customer),false);
});
test('lọc đúng 0/1/2/3 buổi, không báo quá hạn khi đã hết buổi, nợ lẻ hay tạm dừng',()=>{
  for (const left of [0,1,2,3]) {
    const result=row([{...pkg,usedSessions:5-left}]);
    assert.equal(result.hasLowSession,left===1||left===2);
    assert.equal(result.hasOverdue,left>0);
  }
  assert.equal(row([{...pkg,status:'paused'},{...pkg,kind:'debt'}]).activeCount,0);
  assert.equal(row([{...pkg,nextDueDate:'2026-12-28'}]).hasOverdue,false);
});
test('tổng nợ gồm cả gói đã đóng và ghi nợ, tách riêng từng khách',()=>{
  const r=row([pkg,{...pkg,status:'completed',paidAmount:10},{...pkg,kind:'debt'},{...pkg,customerId:'b'}]);
  assert.equal(r.totalDebt,150);
  assert.equal(r.indebtedPkgs.length,3);
  assert.equal(r.activeCount,1);
});
