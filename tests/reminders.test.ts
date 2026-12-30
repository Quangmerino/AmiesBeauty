import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReminders, countDueToday } from '../src/services/reminderService.ts';

const today='2026-12-28';
const customer={id:'c',phone:'0900000000'};
const packages=['p','q'].map(id=>({id, customerId:'c',status:'active',nextDueDate:today,totalSessions:2,usedSessions:1}));
const appt={status:'planned',date:today,customerId:'c'};
function scopes(appointments,customers=[customer]) {
  return buildReminders(customers,packages,appointments,today).map(row=>row.appointmentScope);
}
test('chỉ đúng gói có nhãn, không suy diễn từ lịch sai chủ hoặc gói đã xóa',()=>{
  assert.deepEqual(scopes([{...appt,packageId:'p'}]),['package',null]);
  assert.deepEqual(scopes([{...appt,packageId:'p',customerId:'wrong'},{...appt,packageId:'deleted'}]),[null,null]);
  assert.deepEqual(scopes([appt,{...appt,packageId:'q'}]),['customer','package']);
});
test('lịch chưa gắn gói chỉ báo ở mức khách, tránh số chung hoặc trống',()=>{
  const byPhone={...appt,customerId:undefined,customerPhone:'+84 900 000 000'};
  assert.deepEqual(scopes([byPhone]),['customer','customer']);
  assert.deepEqual(scopes([byPhone],[customer,{...customer,id:'other'}]),[null,null]);
  assert.deepEqual(scopes([{...byPhone,customerPhone:''}]),[null,null]);
});
test('bỏ qua lịch cũ, hủy và đã làm, giữ đúng mốc nhắc và KPI',()=>{
  assert.deepEqual(scopes([{...appt,status:'cancelled'},{...appt,status:'completed'},
    {...appt,date:'2026-12-27'}]),[null,null]);
  const cases=['27','28','31'].map((d,i)=>({...packages[0],id:String(i),nextDueDate:'2026-12-'+d}));
  cases.push({...packages[0],nextDueDate:'2027-01-01'},{...packages[1],snoozedUntil:'2026-12-29'});
  assert.deepEqual(buildReminders([customer],cases,[],today).map(r=>r.group),['overdue','today','upcoming']);
  assert.equal(countDueToday([customer],cases,today),2);
});
