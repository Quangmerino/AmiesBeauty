import test from 'node:test';
import assert from 'node:assert/strict';
import { customerWrites } from '../src/utils/customerWrites.ts';
import { buildInitialServiceAction, createEmptyInitialServiceDraft } from '../src/utils/initialService.ts';

const customer = {id:'new',fullName:'Test',skinPhotos:[{id:'photo',dataUrl:'abc'}]};
const draft = {...createEmptyInitialServiceDraft('2026-12-28'),mode:'package',
  serviceName:'Test',totalPrice:100000,paidAmount:30000,technicianName:'KTV'};
test('hồ sơ, ảnh, gói, tiền cọc và buổi đầu dùng chung một lô ghi',()=>{
  const action=buildInitialServiceAction(customer,draft);
  const plan=customerWrites(customer,action,[{id:'t',name:'KTV'}]);
  assert.deepEqual(plan.ops.map(op=>op.path[0]),['customers','customers','packages','payments','sessionLogs']);
  assert.equal(plan.light.skinPhotos,undefined);
  assert.equal(plan.createdPayment.customerName,'Test');
  assert.equal(plan.createdLog.technicianId,'t');
  assert.equal(plan.createdPayment.packageId,plan.createdLog.packageId);
  assert.equal(plan.createdPayment.amount,30000);
});
test('thu đủ khi tạo khách chỉ thêm một phiếu, không tạo nợ',()=>{
  const action=buildInitialServiceAction(customer,{...draft,mode:'product',paidAmount:100000});
  const plan=customerWrites(customer,action);
  assert.equal(plan.ops.length,3);
  assert.equal(plan.createdPayment.type,'product');
  assert.equal(plan.createdPayment.customerId,customer.id);
  assert.equal(plan.createdLog,null);
});
test('chặn nhầm khách và lô ảnh quá lớn trước khi ghi',()=>{
  assert.throws(()=>customerWrites(customer,buildInitialServiceAction({...customer,id:'x'},draft)),/không khớp/);
  assert.throws(()=>customerWrites({...customer,skinPhotos:[{dataUrl:'a'.repeat(8*1024**2)}]}),/7 MiB/);
  assert.equal(customerWrites({id:'simple'}).ops.length,1);
});
