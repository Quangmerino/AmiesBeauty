import test from 'node:test';
import assert from 'node:assert/strict';
import { quickSaleRecord } from '../src/utils/customerWrites.ts';

const input={paymentId:'one',type:'single_service',serviceCategory:'nail',itemName:' Demo ',
  amount:50000,method:'cash',paidAt:'2026-12-28',technicianName:'KTV'};
test('thử lại giữ ID phiếu, nhóm hoa hồng và KTV',()=>{
  const techs=[{id:'t',name:'KTV'}];
  const first=quickSaleRecord(input,techs);
  assert.deepEqual(quickSaleRecord(input,techs),first);
  assert.equal(first.id,'one');
  assert.equal(first.itemName,'Demo');
  assert.equal(first.technicianId,'t');
  assert.equal(first.serviceCategory,'nail');
  assert.equal(quickSaleRecord({...input,type:'product'}).serviceCategory,undefined);
});
test('không ghi phiếu số âm, số lẻ hoặc giá trị không hợp lệ',()=>{
  for (const amount of [0,-1,0.1,Infinity,NaN]) assert.throws(()=>quickSaleRecord({...input,amount}));
});
