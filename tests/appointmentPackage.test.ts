import test from 'node:test';
import assert from 'node:assert/strict';
import { matchPackage } from '../src/utils/appointmentPackage.ts';
const customers=[{id:'a',phone:'0900111222'},{id:'b',phone:'+84 900 111 222'}];
const pkg={id:'p',customerId:'a',status:'active',totalSessions:5,usedSessions:1,serviceName:'Móng'};
const packages=[pkg,{...pkg,id:'other',serviceName:'Mi'}];
test('số chung không suy ra người kể cả khi có một gói',()=>{
  const shared=matchPackage({customerPhone:'0900 111 222'},customers,[pkg]);
  assert.ok(shared.warning);
  assert.equal(shared.pkg,undefined);
  assert.equal(matchPackage({customerPhone:'0900111222'},customers.slice(0,1),[pkg]).pkg,pkg);
});
test('không tự chọn gói đầu tiên hoặc gói khác dịch vụ',()=>{
  assert.ok(matchPackage({customerId:'a'},customers,packages).warning);
  assert.equal(matchPackage({customerId:'a',serviceName:'mong'},customers,packages).pkg,pkg);
  assert.equal(matchPackage({customerId:'a',serviceName:'Mi'},customers,[pkg]).pkg,undefined);
  assert.equal(matchPackage({customerId:'a',packageId:'p'},customers,packages).pkg,pkg);
});
test('không đổi sang gói khác nếu liên kết cũ sai chủ, hết buổi, bảo lưu hoặc ghi nợ',()=>{
  for(const patch of [{customerId:'b'},{usedSessions:5},{status:'paused'},{kind:'debt'}]){
    const matched=matchPackage({customerId:'a',packageId:'p'},customers,[{...pkg,...patch},packages[1]]);
    assert.equal(matched.pkg,undefined);
    assert.ok(matched.warning);
  }
});
