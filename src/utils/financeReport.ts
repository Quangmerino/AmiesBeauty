import type { PaymentRecord, ExpenseRecord } from '../types/models';
import type { KtvPeriodReportItem } from './commission';

export type PeriodFilter = 'today' | 'this_month' | 'last_month' | 'all';
/** Tiền tố tháng YYYY-MM tính từ ngày hôm nay (YYYY-MM-DD) */
function getMonthPrefix(today: string, offsetMonths = 0): string {
  const [y, m] = today.split('-').map(Number);
  const d = new Date(y, (m || 1) - 1 + offsetMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function periodMatcher(today: string, period: PeriodFilter) {
  const thisMonth = getMonthPrefix(today, 0);
  const lastMonth = getMonthPrefix(today, -1);

  return (dateStr: string) => {
    if (!dateStr) return period === 'all';
    if (period === 'today') return dateStr === today;
    if (period === 'this_month') return dateStr.startsWith(thisMonth);
    if (period === 'last_month') return dateStr.startsWith(lastMonth);
    return true;
  };

}

export function financeTotals(filteredPayments: PaymentRecord[], filteredExpenses: ExpenseRecord[]) {
  // Phiếu thu orphaned (đã xóa gói/khách) vẫn tính doanh thu
  const totalIncome = filteredPayments.reduce((s, p) => s + p.amount, 0);
  const transferIncome = filteredPayments
    .filter((p) => p.method === 'transfer')
    .reduce((s, p) => s + p.amount, 0);
  const cashIncome = totalIncome - transferIncome;
  const totalExpense = filteredExpenses.reduce((s, e) => s + e.amount, 0);
  return {
    totalIncome,
    transferIncome,
    cashIncome,
    totalExpense,
    netProfit: totalIncome - totalExpense,
  };
}

export function ktvCsv(rows: KtvPeriodReportItem[]) {
  return {
    headers: ['KTV', 'Trạng thái', 'Buổi gói', 'Dịch vụ lẻ', 'Doanh thu dịch vụ', 'Bán sản phẩm', 'Hoa hồng', 'Lương cứng tháng (tham khảo)'],
    rows: rows.map(k => [
      k.name, { active:'Đang làm', inactive:'Đã nghỉ', unknown:'Cần đối chiếu', unassigned:'Chưa gắn' }[k.status],
      k.sessionsCount, k.singleServiceCount, k.sessionRevenue + k.singleServiceRevenue,
      k.productSalesAmount, k.totalCommission, k.baseSalary
    ]),
  };
}
