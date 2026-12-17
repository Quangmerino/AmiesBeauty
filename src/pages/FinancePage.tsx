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
  Loader2,
  Info,
} from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { ProgressBar } from '../components/ui/ProgressBar';
import { EmptyState } from '../components/ui/EmptyState';
import { Button, IconButton, Input, Segmented, ToggleChip } from '../components/ui/form';
import { PaymentModal } from '../components/customer/PaymentModal';
import { QuickSaleModal } from '../components/finance/QuickSaleModal';
import { ExpenseModal } from '../components/finance/ExpenseModal';
import { CreateDebtModal } from '../components/finance/CreateDebtModal';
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
} from '../utils/format';
import { openZaloWithDebtReminder } from '../services/zaloService';
import { getFriendlyErrorMessage } from '../utils/errors';
import { buildKtvPeriodReport, PAY_TYPE_LABELS } from '../utils/commission';

type PeriodFilter = 'today' | 'this_month' | 'last_month' | 'all';
type FinanceTab = 'income' | 'expenses' | 'debt' | 'ktv';

/** Tiền tố tháng YYYY-MM tính từ ngày hôm nay (YYYY-MM-DD) */
function getMonthPrefix(today: string, offsetMonths = 0): string {
  const [y, m] = today.split('-').map(Number);
  const d = new Date(y, (m || 1) - 1 + offsetMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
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
    today,
    dataVersion,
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
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showQuickSale, setShowQuickSale] = useState(false);
  const [showExpense, setShowExpense] = useState(false);
  const [showCreateDebt, setShowCreateDebt] = useState(false);
  const [paymentPkg, setPaymentPkg] = useState<CustomerPackage | null>(null);

  useEffect(() => {
    let cancelled = false;
    const scope =
      period === 'today' || period === 'this_month'
        ? 'this_month'
        : period === 'last_month'
          ? 'last_month'
          : 'all';
    loadFinanceHistory(scope).catch((err) => {
      if (cancelled) return;
      showToast(
        `Không tải được số liệu kỳ đã chọn. ${getFriendlyErrorMessage(err)}`,
        'error'
      );
    });
    return () => {
      cancelled = true;
    };
    // dataVersion: tải lại sau khi khôi phục dữ liệu JSON
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, loadFinanceHistory, dataVersion]);

  const thisMonth = getMonthPrefix(today, 0);
  const lastMonth = getMonthPrefix(today, -1);

  const matchesPeriod = (dateStr: string) => {
    if (!dateStr) return period === 'all';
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [payments, period, today, thisMonth, lastMonth]
  );

  const filteredExpenses = useMemo(
    () => expenses.filter((e) => matchesPeriod(e.date)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [expenses, period, today, thisMonth, lastMonth]
  );

  const filteredLogs = useMemo(
    () => sessionLogs.filter((l) => matchesPeriod(l.date)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sessionLogs, period, today, thisMonth, lastMonth]
  );

  const stats = useMemo(() => {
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
    if (debt <= 0 || settlingPkgId) return;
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
        paidAt: today,
        note: 'Tất toán công nợ',
      });
      showToast(`Đã tất toán công nợ của ${customerName}`, 'success');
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
    try {
      const copied = await openZaloWithDebtReminder({
        spaName: settings.spaName,
        customerName: customer.fullName,
        phone: customer.phone,
        totalDebt: sumDebt,
        items: items.map((i) => ({ serviceName: i.pkg.serviceName, debt: i.debt })),
      });
      if (copied) {
        showToast('Đã copy tin nhắn đối chiếu công nợ & mở Zalo', 'success');
      }
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    }
  };

  // KTV / Technician revenue-sharing summary in selected period
  const ktvStats = useMemo(
    () =>
      buildKtvPeriodReport(
        settings.technicians || [],
        filteredLogs,
        filteredPayments,
        packages
      ),
    [settings.technicians, filteredLogs, filteredPayments, packages]
  );

  const totalKtvCommission = useMemo(
    () => ktvStats.reduce((sum, k) => sum + k.totalCommission, 0),
    [ktvStats]
  );

  const handleDeletePayment = async (pay: PaymentRecord) => {
    if (deletingId) return;
    if (
      !window.confirm(
        `Xóa khoản thu ${formatVND(pay.amount)} ngày ${formatDateVN(pay.paidAt)}?` +
          (pay.packageId && !pay.orphaned
            ? '\nSố tiền đã trả của gói liệu trình sẽ được trừ tương ứng.'
            : '')
      )
    ) {
      return;
    }
    setDeletingId(pay.id);
    try {
      await deletePayment(pay);
      showToast('Đã xóa khoản thu', 'success');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const handleDeleteExpense = async (id: string, title: string) => {
    if (deletingId) return;
    if (!window.confirm(`Xóa khoản chi "${title}"?`)) return;
    setDeletingId(id);
    try {
      await deleteExpense(id);
      showToast('Đã xóa khoản chi', 'success');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportCsv = () => {
    const stamp = today;
    try {
      if (tab === 'expenses') {
        exportToCsv(
          `amies-chi-phi-${period}-${stamp}.csv`,
          ['Ngày', 'Khoản chi', 'Nhóm', 'Số tiền (VNĐ)', 'Ghi chú'],
          filteredExpenses.map((e) => [
            formatDateVN(e.date),
            e.title,
            EXPENSE_CATEGORY_LABELS[e.category] || e.category,
            e.amount,
            e.note || '',
          ])
        );
        showToast('Đã xuất file Excel (.csv) Chi phí', 'success');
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
          ]),
          // Cột SĐT giữ số 0 đầu khi mở bằng Excel
          { textColumns: [1] }
        );
        showToast('Đã xuất file Excel (.csv) Công nợ', 'success');
        return;
      }
      exportToCsv(
        `amies-doanh-thu-${period}-${stamp}.csv`,
        [
          'Ngày thu',
          'Khách hàng',
          'Loại',
          'Dịch vụ / Sản phẩm',
          'Phương thức',
          'Số tiền (VNĐ)',
          'KTV',
          'Ghi chú',
        ],
        filteredPayments.map((p) => {
          const cust = p.customerId ? customerMap.get(p.customerId) : undefined;
          const orphanNote = p.orphaned ? 'Đã xóa gói/khách' : '';
          return [
            formatDateVN(p.paidAt),
            cust?.fullName || p.customerName || 'Khách lẻ',
            PAYMENT_TYPE_LABELS[p.type || 'package'],
            p.itemName || '',
            p.method === 'transfer' ? 'Chuyển khoản' : 'Tiền mặt',
            p.amount,
            p.technicianName || '',
            [p.note, orphanNote].filter(Boolean).join(' • '),
          ];
        })
      );
      showToast('Đã xuất file Excel (.csv) Doanh thu', 'success');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    }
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

  const kpiDim = financeLoading ? 'opacity-50 blur-[1px]' : '';

  return (
    <MobileShell
      title="Doanh thu & Thu chi"
      subtitle="Báo cáo tài chính & KTV"
      rightAction={
        <Button
          size="sm"
          variant="success"
          leftIcon={<Plus className="w-4 h-4" />}
          onClick={() => setShowQuickSale(true)}
        >
          Thu lẻ
        </Button>
      }
    >
      {/* Period Selector + Export CSV */}
      <div className="flex flex-wrap items-center gap-2">
        {periods.map((p) => (
          <ToggleChip key={p.key} active={period === p.key} onClick={() => setPeriod(p.key)}>
            {p.label}
          </ToggleChip>
        ))}
        <Button
          size="sm"
          variant="outline"
          className="ml-auto"
          leftIcon={<Download className="w-4 h-4 text-emerald-600" />}
          onClick={handleExportCsv}
          title="Xuất file CSV mở bằng Excel"
        >
          Excel
        </Button>
      </div>

      {/* Financial KPI Grid */}
      <div className="relative" aria-busy={financeLoading}>
        {financeLoading && (
          <div className="absolute inset-x-0 -top-1 z-10 flex justify-center pointer-events-none">
            <span
              role="status"
              className="inline-flex items-center gap-1.5 px-3 h-8 rounded-full bg-white border border-spa-border shadow-soft text-xs font-semibold text-spa-plum"
            >
              <Loader2 className="w-3.5 h-3.5 animate-spin text-spa-rose" />
              Đang tải số liệu kỳ đã chọn...
            </span>
          </div>
        )}
        <div className={`grid grid-cols-2 gap-2.5 transition ${kpiDim}`}>
          <Card className="space-y-1 min-w-0">
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-medium text-spa-muted">Thực thu</span>
              <TrendingUp className="w-4 h-4 text-emerald-600 shrink-0" />
            </div>
            <p className="text-lg font-bold text-emerald-700 truncate">
              {formatShortVND(stats.totalIncome)}
            </p>
            <p className="text-[11px] text-spa-muted truncate">
              CK {formatShortVND(stats.transferIncome)} • TM {formatShortVND(stats.cashIncome)}
            </p>
          </Card>

          <Card className="space-y-1 min-w-0">
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-medium text-spa-muted">Chi phí</span>
              <TrendingDown className="w-4 h-4 text-amber-600 shrink-0" />
            </div>
            <p className="text-lg font-bold text-amber-700 truncate">
              {formatShortVND(stats.totalExpense)}
            </p>
            <p className="text-[11px] text-spa-muted truncate">
              {filteredExpenses.length} khoản chi
            </p>
          </Card>

          <Card className="space-y-1 min-w-0">
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-medium text-spa-muted">Lãi ròng</span>
              <Wallet className="w-4 h-4 text-spa-rose shrink-0" />
            </div>
            <p
              className={`text-lg font-bold truncate ${
                stats.netProfit >= 0 ? 'text-spa-plum' : 'text-red-600'
              }`}
            >
              {/* formatShortVND đã tự thêm dấu "-" cho số âm */}
              {formatShortVND(stats.netProfit)}
            </p>
            <p className="text-[11px] text-spa-muted truncate">Thực thu − Chi phí</p>
          </Card>

          <Card onClick={() => setTab('debt')} className="space-y-1 min-w-0">
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-medium text-spa-muted">Tổng công nợ</span>
              <CreditCard className="w-4 h-4 text-red-500 shrink-0" />
            </div>
            <p className="text-lg font-bold text-red-600 truncate">
              {formatShortVND(totalDebt)}
            </p>
            <p className="text-[11px] text-spa-muted truncate">
              {debtList.length} gói chưa tất toán
            </p>
          </Card>
        </div>
      </div>

      {/* Quick Action Buttons */}
      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2">
        <Button
          variant="secondary"
          block
          leftIcon={<ShoppingBag className="w-4 h-4 text-emerald-600" />}
          onClick={() => setShowQuickSale(true)}
        >
          Dịch vụ lẻ / Mỹ phẩm
        </Button>
        <Button
          variant="secondary"
          block
          leftIcon={<Receipt className="w-4 h-4 text-amber-600" />}
          onClick={() => setShowExpense(true)}
        >
          Ghi chi phí
        </Button>
      </div>

      {/* Sub-tabs */}
      <Segmented<FinanceTab>
        ariaLabel="Chọn loại báo cáo"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'income', label: `Thu (${filteredPayments.length})` },
          { value: 'expenses', label: `Chi (${filteredExpenses.length})` },
          { value: 'debt', label: `Nợ (${debtList.length})` },
          { value: 'ktv', label: 'KTV' },
        ]}
      />

      {/* TAB: INCOME */}
      {tab === 'income' && (
        <div className={`space-y-2.5 transition ${financeLoading ? 'opacity-60' : ''}`}>
          {filteredPayments.length === 0 ? (
            <EmptyState
              icon={<Wallet className="w-6 h-6" />}
              title={financeLoading ? 'Đang tải khoản thu...' : 'Chưa có khoản thu trong kỳ này'}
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
                    className={`min-w-0 flex-1 ${cust ? 'cursor-pointer' : ''}`}
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-bold text-emerald-700">
                        +{formatVND(pay.amount)}
                      </span>
                      <Badge variant={pay.method === 'transfer' ? 'rose' : 'neutral'}>
                        {pay.method === 'transfer' ? 'CK' : 'TM'}
                      </Badge>
                      {pay.orphaned && (
                        <span className="text-[11px] italic text-spa-muted">
                          đã xóa gói/khách
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-spa-plum truncate mt-0.5">
                      {displayName} • {pay.itemName || PAYMENT_TYPE_LABELS[payType]}
                    </p>
                    <p className="text-xs text-spa-muted truncate">
                      {formatDateVN(pay.paidAt)}
                      {pay.technicianName ? ` • KTV: ${pay.technicianName}` : ''}
                      {pay.note ? ` • ${pay.note}` : ''}
                    </p>
                  </div>
                  <IconButton
                    label="Xóa khoản thu"
                    variant="ghost"
                    className="hover:text-red-600 hover:bg-red-50"
                    disabled={deletingId === pay.id}
                    onClick={() => handleDeletePayment(pay)}
                  >
                    {deletingId === pay.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Trash2 className="w-4 h-4" />
                    )}
                  </IconButton>
                </Card>
              );
            })
          )}
        </div>
      )}

      {/* TAB: EXPENSES */}
      {tab === 'expenses' && (
        <div className={`space-y-2.5 transition ${financeLoading ? 'opacity-60' : ''}`}>
          {filteredExpenses.length === 0 ? (
            <EmptyState
              icon={<Receipt className="w-6 h-6" />}
              title={financeLoading ? 'Đang tải khoản chi...' : 'Chưa có khoản chi nào'}
              description="Ghi lại chi phí nhập mỹ phẩm, điện nước, mặt bằng để tính lãi ròng."
            />
          ) : (
            filteredExpenses.map((exp) => (
              <Card key={exp.id} className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-bold text-amber-700">
                      -{formatVND(exp.amount)}
                    </span>
                    <Badge variant="warning">
                      {EXPENSE_CATEGORY_LABELS[exp.category] || exp.category}
                    </Badge>
                  </div>
                  <p className="text-xs font-semibold text-spa-plum truncate mt-0.5">
                    {exp.title}
                  </p>
                  <p className="text-xs text-spa-muted truncate">
                    {formatDateVN(exp.date)}
                    {exp.note ? ` • ${exp.note}` : ''}
                  </p>
                </div>
                <IconButton
                  label="Xóa chi phí"
                  variant="ghost"
                  className="hover:text-red-600 hover:bg-red-50"
                  disabled={deletingId === exp.id}
                  onClick={() => handleDeleteExpense(exp.id, exp.title)}
                >
                  {deletingId === exp.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                </IconButton>
              </Card>
            ))
          )}
        </div>
      )}

      {/* TAB: DEBT */}
      {tab === 'debt' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button
              className="flex-1 min-w-[150px]"
              leftIcon={<Plus className="w-4 h-4" />}
              onClick={() => setShowCreateDebt(true)}
            >
              Tạo công nợ mới
            </Button>
            <Button
              variant="outline"
              onClick={() => navigate('/debts')}
            >
              Mở trang Công nợ
            </Button>
          </div>
          {debtList.length === 0 ? (
            <EmptyState
              icon={<CreditCard className="w-6 h-6" />}
              title="Không có công nợ"
              description="Tất cả khách hàng đều đã tất toán đầy đủ hoặc bấm Tạo công nợ mới để ghi nhận."
            />
          ) : (
            <>
              <Card className="grid grid-cols-3 gap-2 text-center bg-red-50/40 border-red-200/70">
                <div className="min-w-0">
                  <p className="text-[11px] text-spa-muted">Tổng công nợ</p>
                  <p className="text-sm font-bold text-red-600 mt-0.5 truncate">
                    {formatShortVND(totalDebt)}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-spa-muted">Khách đang nợ</p>
                  <p className="text-sm font-bold text-spa-plum mt-0.5">
                    {groupedDebtByCustomer.length}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-spa-muted">Gói chưa đủ</p>
                  <p className="text-sm font-bold text-spa-plum mt-0.5">{debtList.length}</p>
                </div>
              </Card>

              <Input
                type="search"
                leftIcon={<Search className="w-4 h-4" />}
                value={debtQuery}
                onChange={(e) => setDebtQuery(e.target.value)}
                placeholder="Tìm khách hàng, SĐT hoặc tên gói..."
                aria-label="Tìm công nợ"
              />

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
                        <p className="text-xs text-spa-muted truncate">
                          {customer.phone} • {items.length} gói còn nợ
                        </p>
                      </div>
                      <Badge variant="danger">Nợ {formatVND(custDebt)}</Badge>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1 min-w-[130px] text-emerald-700"
                        leftIcon={<Phone className="w-4 h-4" />}
                        onClick={() => {
                          window.location.href = `tel:${normalizePhone(customer.phone)}`;
                        }}
                      >
                        Gọi khách
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1 min-w-[130px] text-sky-700"
                        leftIcon={<MessageCircle className="w-4 h-4" />}
                        onClick={() => handleZaloDebt(customer, items, custDebt)}
                      >
                        Nhắc nợ Zalo
                      </Button>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-spa-border/70">
                      {items.map(({ pkg, debt }) => (
                        <div
                          key={pkg.id}
                          className="p-2.5 rounded-xl bg-spa-cream/70 border border-spa-border space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                                <Badge variant={pkg.kind === 'debt' ? 'warning' : 'rose'}>
                                  {pkg.kind === 'debt' ? 'Ghi nợ' : 'Gói liệu trình'}
                                </Badge>
                              </div>
                              <p className="text-xs font-semibold text-spa-plum truncate">
                                {pkg.serviceName}
                              </p>
                              <p className="text-[11px] text-spa-muted">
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
                          <div className="flex flex-wrap gap-2">
                            <Button
                              size="sm"
                              variant="success"
                              className="flex-1 min-w-[130px]"
                              leftIcon={<CreditCard className="w-4 h-4" />}
                              onClick={() => setPaymentPkg(pkg)}
                            >
                              Thu một phần / Đủ
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="flex-1 min-w-[130px] text-emerald-700"
                              loading={settlingPkgId === pkg.id}
                              disabled={Boolean(settlingPkgId) && settlingPkgId !== pkg.id}
                              leftIcon={<CheckCircle2 className="w-4 h-4" />}
                              onClick={() => handleQuickSettleDebt(pkg, customer.fullName)}
                            >
                              {settlingPkgId === pkg.id ? 'Đang lưu...' : 'Tất toán nhanh'}
                            </Button>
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

      {/* TAB: KTV / TECHNICIAN REVENUE SHARE STATS */}
      {tab === 'ktv' && (
        <div className={`space-y-3 transition ${financeLoading ? 'opacity-60' : ''}`}>
          <div className="flex items-start justify-between gap-2 p-3 rounded-xl bg-spa-cream border border-spa-border text-xs text-spa-muted">
            <div className="flex items-start gap-2 min-w-0">
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-spa-rose-deep" />
              <p className="leading-relaxed">
                Hoa hồng tính theo từng nhóm dịch vụ (% doanh thu hoặc tiền cố định/lần) từ cả
                buổi liệu trình và dịch vụ lẻ. KTV có lương cứng áp dụng mức % thấp hơn.
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="shrink-0"
              onClick={() => navigate('/settings')}
            >
              Cài mức chia
            </Button>
          </div>

          {ktvStats.length > 0 && (
            <Card className="grid grid-cols-2 gap-2 text-center bg-emerald-50/40 border-emerald-200/70">
              <div className="min-w-0">
                <p className="text-[11px] text-spa-muted">Tổng chia sẻ KTV</p>
                <p className="text-base font-bold text-emerald-700 mt-0.5 truncate">
                  {formatShortVND(totalKtvCommission)}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-spa-muted">KTV có phát sinh</p>
                <p className="text-base font-bold text-spa-plum mt-0.5">
                  {ktvStats.length}
                </p>
              </div>
            </Card>
          )}

          {ktvStats.length === 0 ? (
            <EmptyState
              icon={<Users className="w-6 h-6" />}
              title="Chưa có dữ liệu KTV trong kỳ"
              description="Thêm KTV và cài % chia sẻ doanh thu trong Cài đặt, sau đó chọn KTV khi check-in hoặc thu dịch vụ lẻ."
              action={
                <Button size="sm" onClick={() => navigate('/settings')}>
                  Mở Cài đặt KTV
                </Button>
              }
            />
          ) : (
            ktvStats.map((k) => {
              const totalWork = k.sessionsCount + k.singleServiceCount;
              const totalServiceRev = k.sessionRevenue + k.singleServiceRevenue;
              return (
                <Card key={k.key} className="space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h4 className="text-sm font-bold text-spa-plum truncate">{k.name}</h4>
                        {k.status !== 'unknown' && k.status !== 'unassigned' && (
                          <Badge variant={k.payType === 'commission_only' ? 'rose' : 'warning'}>
                            {PAY_TYPE_LABELS[k.payType]}
                          </Badge>
                        )}
                      </div>
                      {k.status === 'unknown' && (
                        <p className="text-xs text-amber-700">Không còn trong danh sách KTV</p>
                      )}
                      {k.status === 'inactive' && (
                        <p className="text-xs text-spa-muted">Đã ẩn (nghỉ)</p>
                      )}
                    </div>
                    <Badge variant="rose">{totalWork} lượt làm</Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-xl bg-emerald-50 min-w-0">
                      <p className="text-[11px] text-emerald-700">Chia sẻ doanh thu</p>
                      <p className="text-sm font-bold text-emerald-700 break-words mt-0.5">
                        {formatVND(k.totalCommission)}
                      </p>
                      {k.baseSalary > 0 && (
                        <p className="text-[11px] text-emerald-800/80 mt-0.5">
                          + Lương cứng {formatShortVND(k.baseSalary)}
                        </p>
                      )}
                    </div>
                    <div className="p-2.5 rounded-xl bg-spa-cream min-w-0">
                      <p className="text-[11px] text-spa-muted">Doanh thu dịch vụ</p>
                      <p className="text-sm font-bold text-spa-plum break-words mt-0.5">
                        {formatShortVND(totalServiceRev)}
                      </p>
                      <p className="text-[11px] text-spa-muted mt-0.5">
                        {k.sessionsCount} buổi gói • {k.singleServiceCount} lẻ
                      </p>
                    </div>
                  </div>

                  {k.byCategory.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-spa-border/70">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-spa-muted">
                        Chi tiết theo nhóm dịch vụ
                      </p>
                      <div className="space-y-1">
                        {k.byCategory.map((cat) => (
                          <div
                            key={cat.category}
                            className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-spa-cream/60 text-xs"
                          >
                            <span className="font-medium text-spa-plum min-w-0 truncate">
                              {cat.label} ({cat.count} lượt • {formatShortVND(cat.revenue)})
                            </span>
                            <span className="font-bold text-emerald-700 shrink-0">
                              {formatVND(cat.commission)}{' '}
                              <span className="font-normal text-spa-muted">({cat.ruleText})</span>
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {k.productSalesCount > 0 && (
                    <p className="text-xs text-spa-muted pt-1 border-t border-spa-border/60">
                      Bán mỹ phẩm: <strong className="text-spa-plum">{k.productSalesCount} đơn</strong> ({formatVND(k.productSalesAmount)})
                    </p>
                  )}

                  {k.hasMissingRule && k.status !== 'unknown' && k.status !== 'unassigned' && (
                    <p className="text-[11px] text-amber-700">
                      Một số nhóm dịch vụ chưa cài mức chia → tạm tính 0đ. Bấm “Cài mức chia” để bổ sung.
                    </p>
                  )}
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
          showToast('Đã ghi nhận khoản thu mới', 'success');
        }}
      />

      <ExpenseModal
        open={showExpense}
        onClose={() => setShowExpense(false)}
        onSave={async (exp) => {
          await saveExpense(exp);
          showToast('Đã lưu khoản chi phí', 'success');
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
          showToast('Đã ghi nhận thu nợ', 'success');
        }}
      />

      <CreateDebtModal open={showCreateDebt} onClose={() => setShowCreateDebt(false)} />
    </MobileShell>
  );
}
