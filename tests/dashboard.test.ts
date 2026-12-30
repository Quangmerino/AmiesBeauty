import test from 'node:test';
import assert from 'node:assert/strict';
import { reminderSummary, buildReminders, countDueToday, buildInactiveCustomers, buildBirthdayReminders } from '../src/services/reminderService.ts';

const today = '2026-12-31';
const customers = [{id:'a',birthday:'1990-01-01'}];
test('một khách nhiều gói, tạm ẩn, nhắc xong và giới hạn ba ngày',()=>{
  const packages=['2026-12-30',today,'2027-01-03','2027-01-04','invalid',today].map((nextDueDate,id)=>({
    id:String(id),customerId:'a',nextDueDate,status:'active',totalSessions:4,usedSessions:1,
    snoozedUntil:id===5?'2027-01-01':today
  }));
  const summary=()=>reminderSummary(buildReminders(customers,packages,[],today));
  assert.deepEqual(summary().pending.map(x=>x.daysDiff),[-1,0,3]);
  assert.equal(summary().customers,1);
  assert.equal(summary().due,2);
  packages[0].lastRemindedAt=today;
  assert.equal(summary().due,1);
  assert.equal(summary().reminded,1);
  assert.equal(countDueToday(customers,packages,today),1);
});
test('sinh nhật qua năm và mốc vắng 59, 60, 61 ngày',()=>{
  assert.equal(buildBirthdayReminders(customers,14,today)[0].daysUntil,1);
  const rows=['2026-11-02','2026-11-01','2026-10-31'].map((lastVisitDate,id)=>({id,lastVisitDate}));
  assert.deepEqual(buildInactiveCustomers(rows,[],60,today).map(x=>x.daysSinceLastVisit),[61,60]);
});
