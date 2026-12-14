import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  CreditCard,
  Plus,
  Trash2,
  Phone,
  Users,
  ShoppingBag,
  Receipt,
  Download,
  Search,
  MessageCircle,
  CheckCircle2,
} from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { ProgressBar } from '../components/ui/ProgressBar';
import { EmptyState } from '../components/ui/EmptyState';
import { PaymentModal } from '../components/customer/PaymentModal';
import { QuickSaleModal } from '../components/finance/QuickSaleModal';
import { ExpenseModal } from '../components/finance/ExpenseModal';
import { useToast } from '../components/ui/Toast';
import { useApp } from '../store/AppContext';
import type { Customer, CustomerPackage, PaymentRecord } from '../types/models';
import {
  CUSTOMER_SOURCE_LABELS,
  EXPENSE_CATEGORY_LABELS,
  PAYMENT_TYPE_LABELS,
  exportToCsv,
  formatDateVN,
  formatShortVND,
  formatVND,
  normalizePhone,
  normalizeVietnamese,
  todayISO,
} from '../utils/format';
import { openZaloWithDebtReminder } from '../services/zaloService';
import { getFriendlyErrorMessage } from '../utils/errors';

type PeriodFilter = 'today' | 'this_month' | 'last_month' | 'all';
type FinanceTab = 'income' | 'expenses' | 'debt' | 'ktv';

function getMonthPrefix(offsetMonths = 0): string {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() + offsetMonths);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function FinancePage() {
  const {
    settings,
    services,
    products,
    customers,
    packages,
    sessionLogs,
    payments,
    expenses,
    financeLoading,
    loadFinanceHistory,
    recordPayment,
    recordQuickSale,
    deletePayment,
    saveExpense,
    deleteExpense,
  } = useApp();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialTabParam = searchParams.get('tab');
  const [period, setPeriod] = useState<PeriodFilter>('this_month');
  const [tab, setTab] = useState<FinanceTab>(
    initialTabParam === 'expenses' ||
      initialTabParam === 'debt' ||
      initialTabParam === 'ktv'
      ? initialTabParam
      : 'income'
  );
  const [debtQuery, setDebtQuery] = useState('');
  const [settlingPkgId, setSettlingPkgId] = useState<string | null>(null);
  const [showQuickSale, setShowQuickSale] = useState(false);
  const [showExpense, setShowExpense] = useState(false);
  const [paymentPkg, setPaymentPkg] = useState<CustomerPackage | null>(null);

  useEffect(() => {
    const scope =
      period === 'today' || period === 'this_month'
        ? 'this_month'
        : period === 'last_month'
          ? 'last_month'
          : 'all';
    loadFinanceHistory(scope);
  }, [period, loadFinanceHistory]);

  const today = todayISO();
  const thisMonth = getMonthPrefix(0);
  const lastMonth = getMonthPrefix(-1);

  const matchesPeriod = (dateStr: string) => {
    if (period === 'today') return dateStr === today;
    if (period === 'this_month') return dateStr.startsWith(thisMonth);
    if (period === 'last_month') return dateStr.startsWith(lastMonth);
    return true;
  };

  const customerMap = useMemo(
    () => new Map(customers.map((c) => [c.id, c])),
    [customers]
  );

  const filteredPayments = useMemo(
    () => payments.filter((p) => matchesPeriod(p.paidAt)),
    [payments, period, today, thisMonth, lastMonth]
  );

  const filteredExpenses = useMemo(
    () => expenses.filter((e) => matchesPeriod(e.date)),
    [expenses, period, today, thisMonth, lastMonth]
  );

  const filteredLogs = useMemo(
    () => sessionLogs.filter((l) => matchesPeriod(l.date)),
    [sessionLogs, period, today, thisMonth, lastMonth]
  );

  const stats = useMemo(() => {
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
  }, [filteredPayments, filteredExpenses]);

  const debtList = useMemo(() => {
    return packages
      .map((pkg) => ({
        pkg,
        customer: customerMap.get(pkg.customerId),
        debt: Math.max(0, pkg.totalPrice - pkg.paidAmount),
      }))
      .filter((x) => x.debt > 0 && x.customer)
      .sort((a, b) => b.debt - a.debt);
  }, [packages, customerMap]);

  const totalDebt = useMemo(
    () => debtList.reduce((s, item) => s + item.debt, 0),
    [debtList]
  );

  const groupedDebtByCustomer = useMemo(() => {
    const map = new Map<
      string,
      {
        customer: Customer;
        items: { pkg: CustomerPackage; debt: number }[];
        totalDebt: number;
      }
    >();
    for (const entry of debtList) {
      if (!entry.customer) continue;
      const existing = map.get(entry.customer.id) || {
        customer: entry.customer,
        items: [],
        totalDebt: 0,
      };
      existing.items.push({ pkg: entry.pkg, debt: entry.debt });
      existing.totalDebt += entry.debt;
      map.set(entry.customer.id, existing);
    }

    const q = normalizeVietnamese(debtQuery);
    const digits = normalizePhone(debtQuery);
    return Array.from(map.values())
      .filter((group) => {
        if (!q && !digits) return true;
        const matchName = q
          ? normalizeVietnamese(group.customer.fullName).includes(q)
          : false;
        const matchPhone = digits
          ? normalizePhone(group.customer.phone).includes(digits)
          : false;
        const matchService = q
          ? group.items.some((i) => normalizeVietnamese(i.pkg.serviceName).includes(q))
          : false;
        return matchName || matchPhone || matchService;
      })
      .sort((a, b) => b.totalDebt - a.totalDebt);
  }, [debtList, debtQuery]);

  const handleQuickSettleDebt = async (pkg: CustomerPackage, customerName: string) => {
    const debt = Math.max(0, pkg.totalPrice - pkg.paidAmount);
    if (debt <= 0) return;
    if (
      !window.confirm(
        `Xác nhận tất toán đủ ${formatVND(debt)} cho ${customerName} (${pkg.serviceName}) bằng Chuyển khoản hôm nay?`
      )
    ) {
      return;
    }
    setSettlingPkgId(pkg.id);
    try {
      await recordPayment({
        pkg,
        amount: debt,
        method: 'transfer',
        paidAt: todayISO(),
        note: 'Tất toán công nợ',
      });
      showToast(`Đã tất toán công nợ của ${customerName}`);
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSettlingPkgId(null);
    }
  };

  const handleZaloDebt = async (
    customer: Customer,
    items: { pkg: CustomerPackage; debt: number }[],
    sumDebt: number
  ) => {
    const copied = await openZaloWithDebtReminder({
      spaName: settings.spaName,
      customerName: customer.fullName,
      phone: customer.phone,
      totalDebt: sumDebt,
      items: items.map((i) => ({ serviceName: i.pkg.serviceName, debt: i.debt })),
    });
    if (copied) {
      showToast('Đã copy tin nhắn đối chiếu công nợ & mở Zalo');
    }
  };

  // KTV / Technician performance summary in selected period
  const ktvStats = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        sessions: number;
        quickSalesCount: number;
        quickSalesAmount: number;
        commissionRate: number;
      }
    >();

    for (const tech of settings.technicians || []) {
      map.set(tech.name, {
        name: tech.name,
        sessions: 0,
        quickSalesCount: 0,
        quickSalesAmount: 0,
        commissionRate: tech.commissionPerSession || 0,
      });
    }

    for (const log of filteredLogs) {
      const name = log.technicianName?.trim() || 'Chưa gắn KTV';
      const entry = map.get(name) || {
        name,
        sessions: 0,
        quickSalesCount: 0,
        quickSalesAmount: 0,
        commissionRate: 0,
      };
      entry.sessions += 1;
      map.set(name, entry);
    }

    for (const pay of filteredPayments) {
      if (pay.type && pay.type !== 'package' && pay.technicianName) {
        const name = pay.technicianName.trim();
        const entry = map.get(name) || {
          name,
          sessions: 0,
          quickSalesCount: 0,
          quickSalesAmount: 0,
          commissionRate: 0,
        };
        entry.quickSalesCount += 1;
        entry.quickSalesAmount += pay.amount;
        map.set(name, entry);
      }
    }

    return Array.from(map.values())
      .filter((x) => x.sessions > 0 || x.quickSalesCount > 0 || x.commissionRate > 0)
      .sort((a, b) => b.sessions - a.sessions);
  }, [settings.technicians, filteredLogs, filteredPayments]);

  const handleDeletePayment = async (pay: PaymentRecord) => {
    if (
      !window.confirm(
        `Xóa khoản thu ${formatVND(pay.amount)} ngày ${formatDateVN(pay.paidAt)}?`
      )
    ) {
      return;
    }
    await deletePayment(pay);
    showToast('Đã xóa khoản thu', 'info');
  };

  const handleDeleteExpense = async (id: string, title: string) => {
    if (!window.confirm(`Xóa khoản chi "${title}"?`)) return;
    await deleteExpense(id);
    showToast('Đã xóa khoản chi', 'info');
  };

  const handleExportCsv = () => {
    const stamp = today;
    if (tab === 'expenses') {
      exportToCsv(
        `amies-chi-phi-${period}-${stamp}.csv`,
        ['Ngày', 'Khoản chi', 'Nhóm', 'Số tiền (VNĐ)', 'Ghi chú'],
        filteredExpenses.map((e) => [
          formatDateVN(e.date),
          e.title,
          EXPENSE_CATEGORY_LABELS[e.category],
          e.amount,
          e.note || '',
        ])
      );
      showToast('Đã xuất file Excel (.csv) Chi phí');
      return;
    }
    if (tab === 'debt') {
      exportToCsv(
        `amies-cong-no-${stamp}.csv`,
        ['Khách hàng', 'SĐT', 'Gói dịch vụ', 'Tổng giá', 'Đã trả', 'Còn nợ'],
        debtList.map(({ pkg, customer, debt }) => [
          customer?.fullName || '',
          customer?.phone || '',
          pkg.serviceName,
          pkg.totalPrice,
          pkg.paidAmount,
          debt,
        ])
      );
      showToast('Đã xuất file Excel (.csv) Công nợ');
      return;
    }
    exportToCsv(
      `amies-doanh-thu-${period}-${stamp}.csv`,
      ['Ngày thu', 'Khách hàng', 'Loại', 'Dịch vụ / Sản phẩm', 'Phương thức', 'Số tiền (VNĐ)', 'KTV', 'Ghi chú'],
      filteredPayments.map((p) => {
        const cust = p.customerId ? customerMap.get(p.customerId) : undefined;
        return [
          formatDateVN(p.paidAt),
          cust?.fullName || p.customerName || 'Khách lẻ',
          PAYMENT_TYPE_LABELS[p.type || 'package'],
          p.itemName || '',
          p.method === 'transfer' ? 'Chuyển khoản' : 'Tiền mặt',
          p.amount,
          p.technicianName || '',
          p.note || '',
        ];
      })
    );
    showToast('Đã xuất file Excel (.csv) Doanh thu');
  };

  const sourceStats = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of customers) {
      if (!c.source) continue;
      counts.set(c.source, (counts.get(c.source) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([k, count]) => ({
        key: k,
        label: CUSTOMER_SOURCE_LABELS[k as keyof typeof CUSTOMER_SOURCE_LABELS] || k,
        count,
      }))
      .sort((a, b) => b.count - a.count);
  }, [customers]);

  const periods: { key: PeriodFilter; label: string }[] = [
    { key: 'today', label: 'Hôm nay' },
    { key: 'this_month', label: 'Tháng này' },
    { key: 'last_month', label: 'Tháng trước' },
    { key: 'all', label: 'Tất cả' },
  ];

  return (
    <MobileShell
      title="Doanh thu & Thu chi"
      subtitle="Báo cáo tài chính & KTV"
      rightAction={
        <button
          type="button"
          onClick={() => setShowQuickSale(true)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold shadow-soft"
        >
          <Plus className="w-4 h-4" />
          <span>Thu lẻ</span>
        </button>
      }
    >
      {/* Period Selector + Export CSV */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {periods.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => setPeriod(p.key)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                period === p.key
                  ? 'bg-spa-rose text-white border-spa-rose-deep'
                  : 'bg-white text-spa-muted border-spa-border'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-spa-border text-spa-plum text-[11px] font-semibold"
          title="Xuất file CSV mở bằng Excel"
        >
          <Download className="w-3.5 h-3.5 text-emerald-600" />
          <span>Excel</span>
        </button>
      </div>

      {financeLoading && (
        <p className="text-[11px] text-spa-muted text-center animate-pulse">
          Đang tải dữ liệu kỳ đã chọn...
        </p>
      )}

      {/* Financial KPI Grid */}
      <div className="grid grid-cols-2 gap-2.5">
        <Card className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-spa-muted">Thực thu</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-lg font-bold text-emerald-700">
            {formatShortVND(stats.totalIncome)}
          </p>
          <p className="text-[10px] text-spa-muted">
            CK {formatShortVND(stats.transferIncome)} • TM {formatShortVND(stats.cashIncome)}
          </p>
        </Card>

        <Card className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-spa-muted">Chi phí</span>
            <TrendingDown className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-lg font-bold text-amber-700">
            {formatShortVND(stats.totalExpense)}
          </p>
          <p className="text-[10px] text-spa-muted">
            {filteredExpenses.length} khoản chi
          </p>
        </Card>

        <Card className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-spa-muted">Lãi ròng</span>
            <Wallet className="w-4 h-4 text-spa-rose" />
          </div>
          <p
            className={`text-lg font-bold ${
              stats.netProfit >= 0 ? 'text-spa-plum' : 'text-red-600'
            }`}
          >
            {stats.netProfit < 0 ? '-' : ''}
            {formatShortVND(Math.abs(stats.netProfit))}
          </p>
          <p className="text-[10px] text-spa-muted">Thực thu − Chi phí</p>
        </Card>

        <Card onClick={() => setTab('debt')} className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-spa-muted">Tổng công nợ</span>
            <CreditCard className="w-4 h-4 text-red-500" />
          </div>
          <p className="text-lg font-bold text-red-600">
            {formatShortVND(totalDebt)}
          </p>
          <p className="text-[10px] text-spa-muted">{debtList.length} gói chưa tất toán</p>
        </Card>
      </div>

      {/* Quick Action Buttons */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setShowQuickSale(true)}
          className="py-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold flex items-center justify-center gap-1.5"
        >
          <ShoppingBag className="w-4 h-4" />
          <span>+ Dịch vụ lẻ / Mỹ phẩm</span>
        </button>
        <button
          type="button"
          onClick={() => setShowExpense(true)}
          className="py-2.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold flex items-center justify-center gap-1.5"
        >
          <Receipt className="w-4 h-4" />
          <span>+ Ghi chi phí</span>
        </button>
      </div>

      {/* Sub-tabs */}
      <div className="grid grid-cols-4 gap-1 p-1 bg-white border border-spa-border rounded-2xl">
        {[
          { key: 'income', label: `Thu (${filteredPayments.length})` },
          { key: 'expenses', label: `Chi (${filteredExpenses.length})` },
          { key: 'debt', label: `Nợ (${debtList.length})` },
          { key: 'ktv', label: 'KTV' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key as FinanceTab)}
            className={`py-2 px-1 rounded-xl text-[11px] font-semibold transition-colors ${
              tab === t.key
                ? 'bg-spa-rose text-white shadow-sm'
                : 'text-spa-muted hover:text-spa-plum'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB: INCOME */}
      {tab === 'income' && (
        <div className="space-y-2.5">
          {filteredPayments.length === 0 ? (
            <EmptyState
              icon={<Wallet className="w-6 h-6" />}
              title="Chưa có khoản thu trong kỳ này"
              description="Khoản thu gói liệu trình, dịch vụ lẻ và mỹ phẩm sẽ hiện tại đây."
            />
          ) : (
            filteredPayments.map((pay) => {
              const cust = pay.customerId ? customerMap.get(pay.customerId) : undefined;
              const displayName = cust?.fullName || pay.customerName || 'Khách lẻ';
              const payType = pay.type || 'package';
              return (
                <Card key={pay.id} className="flex items-center justify-between gap-2">
                  <div
                    onClick={() => cust && navigate(`/customers/${cust.id}`)}
                    className={`min-w-0 ${cust ? 'cursor-pointer' : ''}`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-bold text-emerald-700">
                        +{formatVND(pay.amount)}
                      </span>
                      <Badge variant={pay.method === 'transfer' ? 'rose' : 'neutral'}>
                        {pay.method === 'transfer' ? 'CK' : 'TM'}
                      </Badge>
                    </div>
                    <p className="text-xs font-semibold text-spa-plum truncate mt-0.5">
                      {displayName} • {pay.itemName || PAYMENT_TYPE_LABELS[payType]}
                    </p>
                    <p className="text-[11px] text-spa-muted truncate">
                      {formatDateVN(pay.paidAt)}
                      {pay.technicianName ? ` • KTV: ${pay.technicianName}` : ''}
                      {pay.note ? ` • ${pay.note}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeletePayment(pay)}
                    className="p-2 rounded-xl text-spa-muted hover:text-red-600 hover:bg-red-50 shrink-0"
                    aria-label="Xóa khoản thu"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </Card>
              );
            })
          )}
        </div>
      )}

      {/* TAB: EXPENSES */}
      {tab === 'expenses' && (
        <div className="space-y-2.5">
          {filteredExpenses.length === 0 ? (
            <EmptyState
              icon={<Receipt className="w-6 h-6" />}
              title="Chưa có khoản chi nào"
              description="Ghi lại chi phí nhập mỹ phẩm, điện nước, mặt bằng để tính lãi ròng."
            />
          ) : (
            filteredExpenses.map((exp) => (
              <Card key={exp.id} className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-bold text-amber-700">
                      -{formatVND(exp.amount)}
                    </span>
                    <Badge variant="warning">
                      {EXPENSE_CATEGORY_LABELS[exp.category]}
                    </Badge>
                  </div>
                  <p className="text-xs font-semibold text-spa-plum truncate mt-0.5">
                    {exp.title}
                  </p>
                  <p className="text-[11px] text-spa-muted truncate">
                    {formatDateVN(exp.date)}
                    {exp.note ? ` • ${exp.note}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteExpense(exp.id, exp.title)}
                  className="p-2 rounded-xl text-spa-muted hover:text-red-600 hover:bg-red-50 shrink-0"
                  aria-label="Xóa chi phí"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </Card>
            ))
          )}
        </div>
      )}

      {/* TAB: DEBT */}
      {tab === 'debt' && (
        <div className="space-y-3">
          {debtList.length === 0 ? (
            <EmptyState
              icon={<CreditCard className="w-6 h-6" />}
              title="Không có công nợ"
              description="Tất cả khách hàng đều đã tất toán đầy đủ."
            />
          ) : (
            <>
              <Card className="grid grid-cols-3 gap-2 text-center bg-red-50/40 border-red-200/70">
                <div>
                  <p className="text-[10px] text-spa-muted">Tổng công nợ</p>
                  <p className="text-sm font-bold text-red-600 mt-0.5">
                    {formatShortVND(totalDebt)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-spa-muted">Khách đang nợ</p>
                  <p className="text-sm font-bold text-spa-plum mt-0.5">
                    {groupedDebtByCustomer.length}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-spa-muted">Gói chưa đủ</p>
                  <p className="text-sm font-bold text-spa-plum mt-0.5">
                    {debtList.length}
                  </p>
                </div>
              </Card>

              <div className="relative">
                <Search className="w-4 h-4 text-spa-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  value={debtQuery}
                  onChange={(e) => setDebtQuery(e.target.value)}
                  placeholder="Tìm khách hàng, SĐT hoặc tên gói..."
                  className="w-full pl-10 pr-4 py-2 rounded-2xl bg-white border border-spa-border text-xs focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
                />
              </div>

              {groupedDebtByCustomer.length === 0 ? (
                <EmptyState
                  icon={<Search className="w-6 h-6" />}
                  title="Không tìm thấy công nợ phù hợp"
                  description="Thử tìm với tên hoặc số điện thoại khác."
                />
              ) : (
                groupedDebtByCustomer.map(({ customer, items, totalDebt: custDebt }) => (
                  <Card key={customer.id} className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div
                        onClick={() => navigate(`/customers/${customer.id}?tab=payments`)}
                        className="min-w-0 cursor-pointer"
                      >
                        <p className="text-sm font-bold text-spa-plum truncate">
                          {customer.fullName}
                        </p>
                        <p className="text-[11px] text-spa-muted">
                          {customer.phone} • {items.length} gói còn nợ
                        </p>
                      </div>
                      <Badge variant="danger">Nợ {formatVND(custDebt)}</Badge>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      <a
                        href={`tel:${customer.phone}`}
                        className="py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold flex items-center justify-center gap-1"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>Gọi khách</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => handleZaloDebt(customer, items, custDebt)}
                        className="py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 text-xs font-semibold flex items-center justify-center gap-1"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Nhắc nợ Zalo</span>
                      </button>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-spa-border/70">
                      {items.map(({ pkg, debt }) => (
                        <div
                          key={pkg.id}
                          className="p-2.5 rounded-xl bg-spa-cream/70 border border-spa-border space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-spa-plum truncate">
                                {pkg.serviceName}
                              </p>
                              <p className="text-[10px] text-spa-muted">
                                Mua {formatDateVN(pkg.purchasedAt)} • Đã trả{' '}
                                {formatShortVND(pkg.paidAmount)}/{formatShortVND(pkg.totalPrice)}
                              </p>
                            </div>
                            <span className="text-xs font-bold text-red-600 shrink-0">
                              {formatVND(debt)}
                            </span>
                          </div>
                          <ProgressBar
                            value={pkg.paidAmount}
                            max={pkg.totalPrice}
                            colorClass="bg-emerald-500"
                            bgClass="bg-red-200"
                          />
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPaymentPkg(pkg)}
                              className="py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold flex items-center justify-center gap-1"
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                              <span>Thu một phần / Đủ</span>
                            </button>
                            <button
                              type="button"
                              disabled={settlingPkgId === pkg.id}
                              onClick={() => handleQuickSettleDebt(pkg, customer.fullName)}
                              className="py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-700 text-xs font-semibold flex items-center justify-center gap-1 disabled:opacity-60"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>
                                {settlingPkgId === pkg.id ? 'Đang lưu...' : 'Tất toán nhanh'}
                              </span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </Card>
                ))
              )}
            </>
          )}
        </div>
      )}

      {/* TAB: KTV / TECHNICIAN TOUR STATS */}
      {tab === 'ktv' && (
        <div className="space-y-2.5">
          {ktvStats.length === 0 ? (
            <EmptyState
              icon={<Users className="w-6 h-6" />}
              title="Chưa có dữ liệu KTV trong kỳ"
              description="Thêm danh sách KTV trong Cài đặt và chọn KTV khi check-in buổi làm."
            />
          ) : (
            ktvStats.map((k) => {
              const estCommission =
                k.commissionRate > 0 ? k.sessions * k.commissionRate : 0;
              return (
                <Card key={k.name} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-spa-plum">{k.name}</h4>
                    <Badge variant="rose">{k.sessions} buổi làm</Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2 rounded-xl bg-spa-cream">
                      <p className="text-[10px] text-spa-muted">Dịch vụ lẻ / Bán hàng</p>
                      <p className="font-bold text-spa-plum">
                        {k.quickSalesCount} đơn ({formatShortVND(k.quickSalesAmount)})
                      </p>
                    </div>
                    <div className="p-2 rounded-xl bg-emerald-50">
                      <p className="text-[10px] text-emerald-700">Tiền tour dự kiến</p>
                      <p className="font-bold text-emerald-700">
                        {estCommission > 0
                          ? formatVND(estCommission)
                          : 'Chưa cài mức tour'}
                      </p>
                    </div>
                  </div>
                </Card>
              );
            })
          )}
        </div>
      )}

      {/* F6: Customer Source Breakdown */}
      {sourceStats.length > 0 && (
        <Card className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-spa-muted">
            Thống kê nguồn khách hàng
          </p>
          <div className="flex flex-wrap gap-1.5">
            {sourceStats.map((s) => (
              <Badge key={s.key} variant="neutral">
                {s.label}: <strong className="ml-1 text-spa-plum">{s.count}</strong>
              </Badge>
            ))}
          </div>
        </Card>
      )}

      <QuickSaleModal
        open={showQuickSale}
        onClose={() => setShowQuickSale(false)}
        customers={customers}
        services={services}
        products={products}
        technicians={settings.technicians}
        onSave={async (input) => {
          await recordQuickSale(input);
          showToast('Đã ghi nhận khoản thu mới');
        }}
      />

      <ExpenseModal
        open={showExpense}
        onClose={() => setShowExpense(false)}
        onSave={async (exp) => {
          await saveExpense(exp);
          showToast('Đã lưu khoản chi phí');
        }}
      />

      <PaymentModal
        open={Boolean(paymentPkg)}
        onClose={() => setPaymentPkg(null)}
        pkg={paymentPkg}
        customerName={
          paymentPkg ? customerMap.get(paymentPkg.customerId)?.fullName : undefined
        }
        onConfirm={async (input) => {
          await recordPayment(input);
          showToast('Đã ghi nhận thu nợ');
        }}
      />
    </MobileShell>
  );
}
