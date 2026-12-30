import test from 'node:test';
import assert from 'node:assert/strict';
import { buildKtvPeriodReport } from '../src/utils/commission.ts';
import { quickSaleRecord } from '../src/utils/customerWrites.ts';

const lan = { id:'a', name:'Lan', active:true, payType:'base_salary', baseSalary:6000000,
  commissionRules:{ nail:{mode:'percent',value:30}, skincare:{mode:'fixed',value:70000} } };
const other = {...lan, id:'b', name:' LAN ', active:false};
const sale = { type:'single_service', serviceCategory:'nail', technicianName:'Lan', amount:200000, paidAt:'2026-12-01', method:'cash', itemName:'Nail' };

test('trùng tên không tự chọn người, không chuyển hoa hồng từ ID đã xóa', () => {
  const payment = quickSaleRecord(sale,[lan,other]);
  assert.equal(payment.technicianId,undefined);
  for (const report of [buildKtvPeriodReport([lan,other],[],[payment],[]),
    buildKtvPeriodReport([lan],[],[{...payment,technicianId:'removed'}],[])]) {
    assert.equal(report.find(k=>k.singleServiceCount)?.status,'unknown');
    assert.equal(report.reduce((sum,k)=>sum+k.totalCommission,0),0);
  }
});
test('ưu tiên ID khi đổi tên, tính riêng lương, buổi gói, dịch vụ lẻ và mỹ phẩm',()=>{
  const report = buildKtvPeriodReport([lan,other],[{packageId:'p', technicianId:'a', technicianName:'Cũ'}],
    [{...sale,technicianId:'a'}, {...sale,type:'product',technicianId:'a'}, {...sale,technicianId:'b'}, {...sale,technicianName:''}],
    [{id:'p',category:'skincare',totalPrice:900000,totalSessions:3}]);
  const row = report.find(k=>k.techId==='a');
  assert.equal(row.sessionRevenue,300000);
  assert.equal(row.totalCommission,130000);
  assert.equal(row.productSalesAmount,200000);
  assert.equal(row.baseSalary,6000000);
  assert.equal(report.find(k=>k.status==='inactive').totalCommission,60000);
  assert.equal(report.find(k=>k.status==='unassigned').singleServiceRevenue,200000);
});
