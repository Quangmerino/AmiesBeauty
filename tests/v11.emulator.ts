// Chạy riêng với Firestore Emulator cục bộ, dùng rules của dự án.
import { registerHooks } from 'node:module';
import { parseBackup } from '../src/utils/backup.ts';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase/app';
import {
  connectFirestoreEmulator, getFirestore, doc, getDocFromServer, setDoc, runTransaction,
  getDocsFromServer, collection, query, where, terminate,
} from 'firebase/firestore';
import { collectPayment, cancelPayment } from '../src/services/repository/paymentTransactions.ts';
import { checkin, undoCheckin, writeAppointment } from '../src/services/repository/sessionTransactions.ts';

const endpoint = process.env.FIRESTORE_EMULATOR_HOST?.match(/^127\.0\.0\.1:(\d+)$/);
assert.ok(endpoint, 'Cần đặt FIRESTORE_EMULATOR_HOST=127.0.0.1:<port>');
const email = readFileSync('firestore.rules', 'utf8').match(/in \['([^']+)'/)?.[1];
assert.ok(email);
const apps = ['one','two'].map(name => initializeApp({projectId:'demo-v11'},name));
const clients = apps.map(app => {
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', Number(endpoint[1]), {
    mockUserToken: { sub: app.name, email, email_verified:true },
  });
  return db;
});
const [db] = clients;
const id = randomUUID();
const pkg = {id,customerId:id,status:'active',totalPrice:100000,paidAmount:0,usedSessions:9,totalSessions:10,cycleDays:7};
const appt = {id,customerId:id,packageId:id,status:'completed',updatedAt:'t0'};
const pkgRef = doc(db,'packages',id);
const apptRef = doc(db,'appointments',id);
async function race(fn) {
  const results = await Promise.allSettled(clients.map((client,i) =>
    runTransaction(client, tx => fn(client,tx,i))));
  assert.equal(results.filter(x => x.status === 'fulfilled').length,1,JSON.stringify(results));
  return String(results.find(x => x.status === 'rejected')?.reason);
}
const records = async (name, field, value) =>
  (await getDocsFromServer(query(collection(db,name),where(field,'==',value)))).docs;
try {
  // Nạp repository TS bằng Node 24, thay cấu hình thật bằng kết nối giả lập.
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === '../firebase/config') {
        return { shortCircuit:true, url:'data:text/javascript,export const getFirebaseServices=()=>({db:globalThis.localDb}),hasFirebaseConfig=()=>true' };
      }
      if (specifier.startsWith('.') && !specifier.endsWith('.ts') && context.parentURL?.includes('/src/')) {
        return next(specifier + '.ts', context);
      }
      return next(specifier,context);
    }
  });
  globalThis.localDb = db;
  const { CloudRepository } = await import('../src/services/repository/cloudRepository.ts');
  hooks.deregister();
  const repo = new CloudRepository();
  const day = '2026-12-28';
  const backup = parseBackup(JSON.stringify({
    version:4, exportedAt:new Date().toISOString(),
    settings:{spaName:'Demo',spaPhone:'',spaZaloPhone:'',technicians:[]},
    customers:[{id,fullName:'Demo',phone:'',skinConditions:[],createdAt:day,updatedAt:day,
      skinPhotos:[{id:'before',takenAt:day,dataUrl:'data:image/jpeg;base64,YQ=='}]}],
    packages:[{...pkg,serviceName:'Sample',purchasedAt:day,paidAmount:10000}],
    payments:[{id,customerId:id,packageId:id,method:'cash',paidAt:day,amount:10000}],
    sessionLogs:[],expenses:[],appointments:[],
    services:[{id,name:'Sample',category:'other',defaultSessions:1,defaultCycleDays:7,
      defaultPrice:100000,durationMinutes:60,isPublished:true}],
    products:[{id,name:'Demo',category:'other',description:'',price:100,displayPriority:1,isPublished:true,updatedAt:day}],
  }));
  await repo.importAll(backup);
  const exported = parseBackup(JSON.stringify(await repo.exportAll()));
  assert.deepEqual(exported.customers,backup.customers);
  assert.deepEqual(exported.packages,backup.packages);
  assert.deepEqual(exported.payments,backup.payments);
  assert.deepEqual(exported.settings,backup.settings);
  await repo.importAll(parseBackup(JSON.stringify({...exported,services:[],products:undefined})));
  for (const group of ['services','products']) {
    assert.equal((await getDocFromServer(doc(db,'publicCatalog',group,'items',id))).exists(),true);
  }
  await repo.importAll({...exported,services:[{...exported.services[0],isPublished:false}]});
  assert.equal((await getDocFromServer(doc(db,'publicCatalog','services','items',id))).exists(),false);
  console.log('PASS backup roundtrip + catalog merge');
  const { disableNetwork, enableNetwork } = await import('firebase/firestore');
  await disableNetwork(db);
  try {
    await assert.rejects(repo.exportAll(), /offline|server|mạng/i);
  } finally {
    await enableNetwork(db);
  }
  console.log('PASS offline backup refused');

  const visitor = initializeApp({projectId:'demo-v11'},'visitor');
  const publicDb = getFirestore(visitor);
  connectFirestoreEmulator(publicDb,'127.0.0.1',Number(endpoint[1]));
  try {
    const publicRef = doc(publicDb,'publicCatalog','products','items',id);
    assert.equal((await getDocFromServer(publicRef)).exists(),true);
    await assert.rejects(setDoc(publicRef,{price:0}),{code:'permission-denied'});
    for (const path of ['customers/'+id,'customers/'+id+'/photos/before','payments/'+id,
      'settings/main','appointments/'+id,'expenses/'+id]) {
      await assert.rejects(getDocFromServer(doc(publicDb,path)),{code:'permission-denied'});
    }
  } finally {
    await terminate(publicDb);
    await deleteApp(visitor);
  }
  console.log('PASS public catalog read only and private data denied');

  const expense={id:'expense',title:'Test',category:'other',amount:120000,date:'2026-11-30'};
  await repo.saveExpense(expense);
  assert.equal((await repo.listExpenses('2026-12-01')).length,0);
  assert.deepEqual(await repo.listExpenses('2026-11-30'),[expense]);
  const revised={...expense,amount:100000,date:'2026-12-01'};
  await repo.saveExpense(revised);
  assert.deepEqual(await repo.listExpenses(),[revised]);
  await repo.deleteExpense(expense.id);
  assert.deepEqual(await repo.listExpenses(),[]);
  console.log('PASS expense creation, month boundary, edit and deletion');
  await repo.deletePayment(backup.payments[0]);
  await setDoc(pkgRef,pkg);
  await setDoc(apptRef,appt);
  assert.match(await race((client,tx,i) => collectPayment(client,tx,pkg,{
    id:id+i,packageId:id,customerId:id,amount:80000,method:'cash',paidAt:'2026-12-28'
  })), /Số dư/);
  const payments = await records('payments','packageId',id);
  assert.equal(payments.length,1);
  assert.equal((await getDocFromServer(pkgRef)).data().paidAmount,80000);
  console.log('PASS collect');
  assert.match(await race((client,tx) => cancelPayment(client,tx,payments[0].data())),/đã bị xóa/);
  assert.equal((await getDocFromServer(pkgRef)).data().paidAmount,0);
  assert.equal((await records('payments','packageId',id)).length,0);
  console.log('PASS cancel');
  assert.match(await race((client,tx,i) => checkin(client,tx,pkg,{
    id:id+i,packageId:id,customerId:id,sessionNumber:10,createdAt:'t1'
  },[{id:id+i,sessionLogId:id+i}],appt)),/hết buổi/);
  const logs = await records('sessionLogs','packageId',id);
  assert.equal(logs.length,1);
  const log = logs[0].data();
  assert.equal((await getDocFromServer(apptRef)).data().checkinLogId,log.id);
  assert.equal((await getDocFromServer(pkgRef)).data().usedSessions,10);
  await assert.rejects(runTransaction(db,tx => writeAppointment(db,tx,appt)),/Liên kết/);
  console.log('PASS checkin');
  const photos = await records('customers/'+id+'/photos','sessionLogId',log.id);
  const appts = await records('appointments','checkinLogId',log.id);
  assert.equal(photos.length,1);
  assert.equal(appts.length,1);
  assert.match(await race((client,tx) => undoCheckin(client,tx,log,undefined,
    photos.map(p => p.id),appts.map(a => a.id))),/mới nhất/);
  assert.equal((await getDocFromServer(pkgRef)).data().usedSessions,9);
  assert.equal((await getDocFromServer(apptRef)).data().checkinLogId,null);
  assert.equal((await getDocFromServer(photos[0].ref)).exists(),false);
  assert.equal((await getDocFromServer(logs[0].ref)).exists(),false);
  console.log('PASS undo');

  const { charge, limits, usage } = await import('../src/utils/sparkBudget.ts');
  const { writeBatch } = await import('firebase/firestore');
  const batch = writeBatch(db);
  for (let i = 0; i < 255; i++) {
    const key = 'test' + i;
    batch.set(doc(db,'customers',key),{id:key,updatedAt:'t'});
  }
  await batch.commit();
  const before = usage();
  const customers = await repo.listCustomers();
  assert.equal(customers.length,256);
  assert.equal(new Set(customers.map(c => c.id)).size,256);
  assert.equal(usage().reads - before.reads,256);
  await repo.listCustomerPhotos('empty');
  assert.equal(usage().reads - before.reads,257);
  const { customerWrites } = await import('../src/utils/customerWrites.ts');
  const { buildInitialServiceAction, createEmptyInitialServiceDraft } = await import('../src/utils/initialService.ts');
  const fresh = {...backup.customers[0],id:'new'};
  const action = buildInitialServiceAction(fresh,{...createEmptyInitialServiceDraft(day),mode:'package',
    serviceName:'Demo',totalPrice:100000,paidAmount:30000});
  const plan = customerWrites(fresh,action);
  const freshRef = doc(db,'customers','new');
  const start = usage();
  await assert.rejects(repo.writeAll([...plan.ops,{type:'update',path:['packages','missing'],data:{paidAmount:1}}]));
  assert.equal((await getDocFromServer(freshRef)).exists(),false);
  await repo.writeAll(plan.ops);
  assert.equal(usage().reads,start.reads);
  assert.equal(usage().writes-start.writes,11);
  assert.equal((await records('payments','customerId','new')).length,1);
  assert.equal((await records('sessionLogs','customerId','new')).length,1);
  assert.equal((await getDocFromServer(doc(db,'customers/new/photos/before'))).exists(),true);
  console.log('PASS customer atomic failure + retry');
  const { buildDebtRecords, createEmptyDebtDraft } = await import('../src/utils/debt.ts');
  const { packageWrites } = await import('../src/utils/customerWrites.ts');
  const debt = buildDebtRecords('new',{...createEmptyDebtDraft(day),title:'Test',totalPrice:90000,paidAmount:20000},[],[]);
  const debtPlan=packageWrites(debt.pkg,'Demo',[],debt.initialPayment);
  const debtStart=usage();
  await repo.writeForCustomer('new',debtPlan.ops,day);
  assert.equal(usage().reads-debtStart.reads,1);
  assert.equal(usage().writes-debtStart.writes,3);
  assert.equal((await getDocFromServer(freshRef)).data().lastVisitDate,day);
  assert.equal((await records('payments','packageId',debt.pkg.id)).length,1);
  await assert.rejects(repo.writeForCustomer('missing',debtPlan.ops,day),/không còn/);
  console.log('PASS debt creation and customer visit');
  const sale={id:'sale',customerId:'new',type:'product',amount:120000,paidAt:'2026-12-29',method:'cash'};
  const saleStart=usage();
  await repo.saveQuickSale(sale);
  assert.equal(usage().reads-saleStart.reads,1);
  assert.equal(usage().writes-saleStart.writes,2);
  await repo.saveQuickSale(sale);
  assert.equal((await records('payments','id','sale')).length,1);
  await repo.saveQuickSale({...sale,id:'older',paidAt:day});
  assert.equal((await getDocFromServer(freshRef)).data().lastVisitDate,sale.paidAt);
  await assert.rejects(repo.saveQuickSale({...sale,id:'orphan',customerId:'missing'}),/không còn/);
  assert.equal((await getDocFromServer(doc(db,'payments','orphan'))).exists(),false);
  const guestStart=usage();
  await repo.saveQuickSale({...sale,id:'guest',customerId:undefined});
  assert.equal(usage().reads,guestStart.reads);
  assert.equal(usage().writes-guestStart.writes,1);
  console.log('PASS quick sale retry, missing customer, older visit and guest');
  const profileStart = usage();
  await repo.patchCustomer('new',{allergies:'Test',deviceSettings:'A'});
  await repo.patchCustomer('new',{allergies:undefined});
  await repo.patchCustomer('new',{});
  assert.equal(usage().reads,profileStart.reads);
  assert.equal(usage().writes-profileStart.writes,2);
  const changed = (await getDocFromServer(freshRef)).data();
  assert.equal(changed.lastVisitDate,sale.paidAt);
  assert.equal(changed.deviceSettings,'A');
  assert.equal('allergies' in changed,false);
  console.log('PASS profile partial update');
  const picRef=doc(db,'customers/new/photos/before');
  const picStart = usage();
  await repo.updatePhotoDetails('new','before',{tag:'after',caption:'  Test  '});
  const pic=(await getDocFromServer(picRef)).data();
  assert.equal(pic.caption,'Test');
  assert.equal(pic.tag,'after');
  assert.equal(pic.dataUrl,fresh.skinPhotos[0].dataUrl);
  await repo.updatePhotoDetails('new','before',{tag:'progress',caption:''});
  assert.equal('caption' in (await getDocFromServer(picRef)).data(),false);
  assert.equal(usage().writes-picStart.writes,2);
  assert.equal(usage().reads,picStart.reads);
  console.log('PASS photo metadata only, no additional reads');
  const logId=plan.createdLog.id;
  const linkedRef=doc(db,'appointments','linked');
  await setDoc(linkedRef,{id:'linked',customerId:'new',checkinLogId:logId});
  await repo.deletePackage(action.pkg.id);
  assert.equal((await getDocFromServer(linkedRef)).data().customerId,'new');
  assert.equal((await getDocFromServer(linkedRef)).data().checkinLogId,null);
  assert.equal((await getDocFromServer(doc(db,'payments',plan.createdPayment.id))).data().orphaned,true);
  const many=writeBatch(db);
  for(let i=0;i<401;i++) many.set(doc(db,'sessionLogs','bulk'+i),{customerId:'new'});
  await many.commit();
  const write=repo.writeAll.bind(repo);
  let batches=0;
  repo.writeAll=async ops=>{
    if (++batches===2) throw Error('interrupted');
    await write(ops);
  };
  await assert.rejects(repo.deleteCustomer('new'),/một phần/);
  assert.equal((await getDocFromServer(freshRef)).exists(),true);
  repo.writeAll=write;
  await repo.deleteCustomer('new');
  assert.equal((await getDocFromServer(freshRef)).exists(),false);
  assert.equal((await getDocFromServer(linkedRef)).data().customerId,null);
  assert.equal((await records('sessionLogs','customerId','new')).length,0);
  assert.equal((await records('packages','customerId','new')).length,0);
  assert.equal((await getDocFromServer(doc(db,'customers/new/photos/before'))).exists(),false);
  const kept=(await getDocFromServer(doc(db,'payments','sale'))).data();
  assert.equal(kept.orphaned,true);
  assert.equal(kept.amount,120000);
  console.log('PASS detach package, preserve revenue and resume interrupted customer deletion');
  const srv={...backup.services[0],isPublished:true};
  const product=backup.products[0];
  await repo.saveService(srv);
  const sync=()=>repo.syncPublicCatalog(backup.settings,[srv],[product]);
  const original=usage();
  assert.equal(await sync(),0);
  assert.equal(usage().writes,original.writes);
  assert.equal(usage().deletes,original.deletes);
  const publicSrv=doc(db,'publicCatalog','services','items',srv.id);
  await setDoc(publicSrv,{id:srv.id,name:'Old'});
  assert.equal(await sync(),1);
  assert.equal((await getDocFromServer(publicSrv)).data().name,srv.name);
  assert.equal(usage().writes-original.writes,1);
  await repo.saveService({...srv,defaultPrice:99999});
  await assert.rejects(sync(),/Dữ liệu đã thay đổi/);
  assert.equal((await getDocFromServer(publicSrv)).data().defaultPrice,99999);
  await repo.deleteService(srv.id);
  assert.equal((await getDocFromServer(publicSrv)).exists(),false);
  assert.equal((await getDocFromServer(pkgRef)).data().totalPrice,pkg.totalPrice);
  assert.equal((await getDocFromServer(pkgRef)).data().totalSessions,pkg.totalSessions);
  await repo.saveProduct({...product,isPublished:false});
  assert.equal((await getDocFromServer(doc(db,'publicCatalog','products','items',product.id))).exists(),false);
  console.log('PASS catalog sync diff, stale tab, private package and publication');
  const created={id:'v13',status:'planned',updatedAt:'t1'};
  const changedAppt={...created,status:'cancelled',updatedAt:'t2'};
  const apptStart=usage();
  await repo.saveAppointment(created);
  await repo.saveAppointment(changedAppt,created);
  assert.equal(usage().reads-apptStart.reads,2);
  await assert.rejects(repo.deleteAppointment(created),/thiết bị khác/);
  await repo.deleteAppointment(changedAppt);
  await assert.rejects(repo.saveAppointment(created,changedAppt),/thiết bị khác/);
  assert.equal((await getDocFromServer(doc(db,'appointments','v13'))).exists(),false);
  console.log('PASS stale appointment edit and delete');
  const visitPkg = {...pkg,id:'visit',customerId:'visit-customer',usedSessions:0};
  const visitLog = {id:'visit-log',packageId:'visit',customerId:'visit-customer',sessionNumber:1,date:day,createdAt:day};
  const visitRef = doc(db,'customers',visitPkg.customerId);
  const visitPkgRef = doc(db,'packages',visitPkg.id);
  await setDoc(visitPkgRef,visitPkg);
  await assert.rejects(repo.checkin(visitPkg,visitLog,[]),/không còn tồn tại/);
  assert.equal((await getDocFromServer(visitPkgRef)).data().usedSessions,0);
  await setDoc(visitRef,{id:visitPkg.customerId});
  const initialUsage=usage();
  const visit=await repo.checkin(visitPkg,visitLog,[]);
  assert.equal(usage().reads-initialUsage.reads,3);
  assert.equal(usage().writes-initialUsage.writes,3);
  assert.equal((await getDocFromServer(visitRef)).data().lastVisitDate,day);
  const older=await repo.checkin(visit.pkg,{...visitLog,id:'older',sessionNumber:2,date:'2026-12-01'},[]);
  assert.equal(older.lastVisit,day);
  assert.equal((await getDocFromServer(visitRef)).data().lastVisitDate,day);
  console.log('PASS atomic checkin and monotonic last visit');
  charge({writes:limits.writes - usage().writes - 1});
  await assert.rejects(repo.saveQuickSale({...sale,id:'overBudget'}),/ngưỡng/);
  assert.equal((await getDocFromServer(doc(db,'payments','overBudget'))).exists(),false);
  await assert.rejects(repo.writeAll(customerWrites({...fresh,id:'blocked'}).ops),/ngưỡng/);
  assert.equal((await getDocFromServer(doc(db,'customers','blocked'))).exists(),false);
  await assert.rejects(repo.importAll({...backup,settings:{...backup.settings,spaName:'Blocked'}}), /ngưỡng/);
  assert.equal((await getDocFromServer(doc(db,'settings','main'))).data().spaName,'Demo');
  charge({reads:limits.reads - usage().reads - 2});
  await assert.rejects(repo.listCustomers(), /ngưỡng/);
  assert.equal(usage().reads,limits.reads);
  console.log('PASS quota pagination, empty query, blocked import and incomplete read');
} finally {
  await Promise.all(clients.map(client => terminate(client)));
  await Promise.all(apps.map(app => deleteApp(app)));
}
