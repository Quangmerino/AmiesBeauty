import test from 'node:test';
import assert from 'node:assert/strict';
import { db, fixture } from './transactionFixture.ts';
import { checkin, editPackage, undoCheckin, writeAppointment } from '../src/services/repository/sessionTransactions.ts';

const pkg = { id: 'p', customerId: 'c', usedSessions: 9, totalSessions: 10, status: 'active', cycleDays: 7 };
const log = { id: 'l', customerId: 'c', packageId: 'p', sessionNumber: 10, createdAt: 't1' };
const photo = { id: 'photo', sessionLogId: 'l' };
const appt = { id: 'a', customerId: 'c', packageId: 'p', status: 'completed', updatedAt: 't0' };
const seed = { 'packages/p': pkg, 'appointments/a': appt };

test('tranh buổi cuối 9/10 chỉ ghi một nhật ký và dừng nhắc', async () => {
  const {docs,run} = fixture(seed);
  const result = await Promise.allSettled(['1','2'].map(id =>
    run(tx => checkin(db, tx, pkg, {...log,id}, []))));
  assert.equal(result.filter(r => r.status === 'fulfilled').length, 1);
  assert.equal(docs.size,3);
  assert.equal(docs.get('packages/p').usedSessions,10);
  assert.equal(docs.get('packages/p').status,'completed');
  assert.equal(docs.get('packages/p').nextDueDate,null);
});
test('liên kết lịch, buổi và ảnh nguyên tử, không bị tab cũ ghi đè', async () => {
  const {docs,run} = fixture(seed);
  await assert.rejects(run(async tx => {
    await checkin(db,tx,pkg,log,[photo],appt);
    throw new Error('mất mạng');
  }));
  assert.deepEqual(Object.fromEntries(docs),seed);
  await run(tx => checkin(db,tx,pkg,log,[photo],appt));
  assert.deepEqual(docs.get('customers/c/photos/photo'),photo);
  assert.equal(docs.get('appointments/a').checkinLogId,'l');
  assert.deepEqual(docs.get('sessionLogs/l'),log);
  await assert.rejects(run(tx => writeAppointment(db,tx,appt)),/Liên kết/);
});
test('không trừ khi lịch đã hủy, đã liên kết hoặc sai gói', async () => {
  for (const fields of [{status:'cancelled'},{checkinLogId:'old'},{packageId:'other'},{customerId:'other'}]) {
    const {docs,run} = fixture({...seed,'appointments/a':{...appt,...fields}});
    await assert.rejects(run(tx => checkin(db,tx,pkg,log,[photo],appt)), /Lịch/);
    assert.equal(docs.size,2);
    assert.deepEqual(docs.get('packages/p'),pkg);
  }
});

test('hoàn tác đồng thời một lần, gỡ lịch và chỉ xóa ảnh của đúng buổi', async () => {
  const {docs,run} = fixture({
    ...seed,
    'sessionLogs/prev': {...log,id:'prev',sessionNumber:9,date:'2026-12-25'},
    'customers/c/photos/keep': {id:'keep',sessionLogId:'prev'},
    'appointments/b': {...appt,id:'b',checkinLogId:'prev'},
  });
  await run(tx => checkin(db,tx,pkg,log,[photo],appt));
  const undo = () => run(tx => undoCheckin(db,tx,log,'prev',['photo','keep'],['a','b']));
  const results = await Promise.allSettled([undo(),undo()]);
  assert.equal(results.filter(r => r.status === 'fulfilled').length,1);
  assert.equal(docs.has('sessionLogs/l'),false);
  assert.equal(docs.has('customers/c/photos/photo'),false);
  assert.equal(docs.has('customers/c/photos/keep'),true);
  assert.equal(docs.get('appointments/b').checkinLogId,'prev');
  assert.equal(docs.get('appointments/a').checkinLogId,null);
  const restored = docs.get('packages/p');
  assert.equal(restored.usedSessions,9);
  assert.equal(restored.status,'active');
  assert.equal(restored.nextDueDate,'2027-01-01');
  await run(tx => checkin(db,tx,restored,{...log,id:'redo'},[],docs.get('appointments/a')));
  assert.equal(docs.get('appointments/a').checkinLogId,'redo');
  assert.equal(docs.get('packages/p').usedSessions,10);
});
test('không hoàn tác buổi cũ nếu gói đã ghi thêm buổi', async () => {
  const {docs,run} = fixture({...seed,'sessionLogs/l':{...log,sessionNumber:8}});
  await assert.rejects(run(tx => undoCheckin(db,tx,{...log,sessionNumber:8},undefined,[],[])), /mới nhất/);
  assert.equal(docs.size,3);
  assert.equal(docs.get('packages/p').usedSessions,9);
});

test('sửa hoặc bảo lưu từ tab cũ không ghi đè tiền hay buổi mới', async () => {
  const current = {...pkg, paidAmount:100};
  const {docs,run} = fixture({'packages/p':current});
  for (const stale of [{paidAmount:0},{usedSessions:8}]) {
    await assert.rejects(run(tx => editPackage(db,tx,{...current,...stale,status:'paused'})), /thay đổi/);
  }
  assert.deepEqual(docs.get('packages/p'),current);
  await run(tx => editPackage(db,tx,{...current,status:'paused'}));
  assert.equal(docs.get('packages/p').status,'paused');
});

test('hai máy cùng đổi trạng thái lịch, giữ kết quả đầu tiên và chỉ mở lại từ bản mới', async()=>{
  const {run,docs}=fixture(seed);
  const change=(status)=>run(tx=>writeAppointment(db,tx,{...appt,status,updatedAt:'t2'},appt));
  const results=await Promise.allSettled([change('cancelled'),change('planned')]);
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
  const latest=docs.get('appointments/a');
  await run(tx=>writeAppointment(db,tx,{...latest,status:'planned',updatedAt:'t3'},latest));
  assert.equal(docs.get('appointments/a').status,'planned');
});
test('không tái tạo lịch đã bị xóa khi bấm lưu từ tab cũ',async()=>{
  const {run,docs}=fixture({});
  await assert.rejects(run(tx=>writeAppointment(db,tx,appt,appt)),/thiết bị khác/);
  assert.equal(docs.size,0);
  await run(tx=>writeAppointment(db,tx,appt));
  assert.equal(docs.size,1);
});

test('gói đang bảo lưu phải mở lại trước khi trừ buổi',async()=>{
  const paused = {...pkg,status:'paused'};
  const {docs,run} = fixture({'packages/p':paused});
  await assert.rejects(run(tx=>checkin(db,tx,paused,log,[])),/thay đổi/);
  assert.deepEqual(docs.get('packages/p'),paused);
});
