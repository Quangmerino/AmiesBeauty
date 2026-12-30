import test from 'node:test';
import assert from 'node:assert/strict';
import { periodMatcher, financeTotals, ktvCsv } from '../src/utils/financeReport.ts';

test('đối soát thu chi cuối tháng, qua năm và phiếu giữ lại sau xóa',()=>{
  const dates=['2026-11-30','2026-12-01','2026-12-31','2027-01-01','2027-01-02'];
  const match = period => dates.filter(periodMatcher('2027-01-01',period));
  assert.deepEqual(match('last_month'),dates.slice(1,3));
  assert.deepEqual(match('today'),[dates[3]]);
  assert.deepEqual(match('this_month'),dates.slice(3));
  assert.deepEqual(match('all'),dates);
  const payments=[{method:'cash',amount:300000,orphaned:true},{method:'transfer',amount:200000}];
  assert.deepEqual(financeTotals(payments,[{amount:120000}]),{totalIncome:500000,transferIncome:200000,cashIncome:300000,totalExpense:120000,netProfit:380000});
  assert.equal(financeTotals(payments,[]).netProfit,500000);
});
test('CSV KTV tách doanh thu dịch vụ, sản phẩm, hoa hồng và lương tháng',()=>{
  const {headers,rows}=ktvCsv([{name:'Lan',status:'active',sessionsCount:2,singleServiceCount:1,sessionRevenue:500000,singleServiceRevenue:200000,productSalesAmount:50000,totalCommission:120000,baseSalary:6000000}]);
  assert.equal(rows[0].length,headers.length);
  assert.deepEqual(rows[0],['Lan','Đang làm',2,1,700000,50000,120000,6000000]);
});
