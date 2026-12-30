import test from 'node:test';
import assert from 'node:assert/strict';
import { conflictFinder, appointmentEnd, isOverdueAppointment } from '../src/utils/appointmentTime.ts';
const day='2026-12-30';
const appt={id:'a',date:day,time:'09:00',technicianName:' An ',durationMinutes:60,status:'planned'};
test('đánh dấu cả thời lượng và không báo nhầm khi hai lịch tiếp giáp',()=>{
  const find=conflictFinder([appt],day,60,'an');
  assert.deepEqual(find('08:00'),[]);
  assert.deepEqual(find('08:30'),[appt]);
  assert.deepEqual(find('09:30'),[appt]);
  assert.deepEqual(find('10:00'),[]);
  assert.equal(appointmentEnd(appt),'10:00');
});
test('phân biệt KTV, bỏ lịch đang sửa và lịch đã hủy',()=>{
  assert.equal(conflictFinder([appt],day,60,'B')('09:00').length,0);
  assert.equal(conflictFinder([appt],day,60,'')('09:00').length,1);
  assert.equal(conflictFinder([appt],day,60,'An','a')('09:00').length,0);
  assert.equal(conflictFinder([{...appt,status:'cancelled'}],day,60,'')('09:00').length,0);
});
test('qua nửa đêm, không báo quá hạn trước khi hết giờ',()=>{
  const late={...appt,time:'23:30'};
  const tomorrow='2026-12-31';
  assert.deepEqual(conflictFinder([late],tomorrow,30,'')('00:00'),[late]);
  assert.equal(isOverdueAppointment(late,tomorrow,10),false);
  assert.equal(isOverdueAppointment(late,tomorrow,30),true);
  assert.equal(appointmentEnd(late),'00:30 (+1 ngày)');
});
