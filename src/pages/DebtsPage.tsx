import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { differenceInCalendarDays, parseISO } from 'date-fns';
import {
  CheckCircle2,
  CreditCard,
  Download,
  MessageCircle,
  Phone,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { ProgressBar } from '../components/ui/ProgressBar';
import { EmptyState } from '../components/ui/EmptyState';
import { Button, IconButton, Input, ToggleChip } from '../components/ui/form';
import { PaymentModal } from '../components/customer/PaymentModal';
import { CreateDebtModal } from '../components/finance/CreateDebtModal';
import { useToast } from '../components/ui/Toast';
import { useApp } from '../store/AppContext';
import type { Customer, CustomerPackage } from '../types/models';
import {
  exportToCsv,
  formatDateVN,
  formatShortVND,
  formatVND,
  normalizePhone,
  normalizeVietnamese,
} from '../utils/format';
import { zaloFeedback, openZaloWithDebtReminder } from '../services/zaloService';
import { getFriendlyErrorMessage } from '../utils/errors';

type DebtFilter = 'all' | 'due' | 'manual' | 'package';

export function DebtsPage() {
  const {
    settings,
    customers,
    packages,
    today,
    recordPayment,
    deletePackage,
  } = useApp();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<DebtFilter>('all');
  const [showCreate, setShowCreate] = useState(false);
  const [paymentPkg, setPaymentPkg] = useState<CustomerPackage | null>(null);
  const [settlingPkgId, setSettlingPkgId] = useState<string | null>(null);
  const [deletingPkgId, setDeletingPkgId] = useState<string | null>(null);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setShowCreate(true);
      const next = new URLSearchParams(searchParams);
      next.delete('new');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const customerMap = useMemo(
    () => new Map(customers.map((c) => [c.id, c])),
    [customers]
  );

  const allDebtItems = useMemo(() => {
    return packages
      .map((pkg) => ({
        pkg,
        customer: customerMap.get(pkg.customerId),
        debt: Math.max(0, pkg.totalPrice - pkg.paidAmount),
      }))
      .filter((x): x is { pkg: CustomerPackage; customer: Customer; debt: number } =>
        Boolean(x.debt > 0 && x.customer)
      )
      .sort((a, b) => b.debt - a.debt);
  }, [packages, customerMap]);

  const totalDebt = useMemo(
    () => allDebtItems.reduce((s, item) => s + item.debt, 0),
    [allDebtItems]
  );

  const overdueCount = useMemo(
    () =>
      allDebtItems.filter(
        ({ pkg }) => pkg.debtDueDate && pkg.debtDueDate <= today
      ).length,
    [allDebtItems, today]
  );

  const filteredItems = useMemo(() => {
    return allDebtItems.filter(({ pkg }) => {
      if (filter === 'due') return Boolean(pkg.debtDueDate && pkg.debtDueDate <= today);
      if (filter === 'manual') return pkg.kind === 'debt';
      if (filter === 'package') return pkg.kind !== 'debt';
      return true;
    });
  }, [allDebtItems, filter, today]);

  const groupedByCustomer = useMemo(() => {
    const map = new Map<
      string,
      {
        customer: Customer;
        items: { pkg: CustomerPackage; debt: number }[];
        totalDebt: number;
      }
    >();

    for (const entry of filteredItems) {
      const existing = map.get(entry.customer.id) || {
        customer: entry.customer,
        items: [],
        totalDebt: 0,
      };
      existing.items.push({ pkg: entry.pkg, debt: entry.debt });
      existing.totalDebt += entry.debt;
      map.set(entry.customer.id, existing);
    }

    const q = normalizeVietnamese(query);
    const digits = normalizePhone(query);
    return Array.from(map.values())
      .filter((group) => {
        if (!q && !digits) return true;
        const matchName = q
          ? normalizeVietnamese(group.customer.fullName).includes(q)
          : false;
        const matchPhone = digits
          ? normalizePhone(group.customer.phone).includes(digits)
          : false;
        const matchItem = q
          ? group.items.some((i) => normalizeVietnamese(i.pkg.serviceName).includes(q))
          : false;
        return matchName || matchPhone || matchItem;
      })
      .sort((a, b) => b.totalDebt - a.totalDebt);
  }, [filteredItems, query]);

  const uniqueDebtCustomerCount = useMemo(
    () => new Set(allDebtItems.map((x) => x.customer.id)).size,
    [allDebtItems]
  );

  const handleQuickSettle = async (pkg: CustomerPackage, customerName: string) => {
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

  const handleDeleteDebt = async (pkg: CustomerPackage, customerName: string) => {
    if (deletingPkgId) return;
    const paidNote =
      pkg.paidAmount > 0
        ? `\nKhoản đã trả trước (${formatVND(pkg.paidAmount)}) vẫn được giữ nguyên trong báo cáo doanh thu.`
        : '';
    if (
      !window.confirm(
        `Xóa khoản công nợ "${pkg.serviceName}" của ${customerName}?${paidNote}`
      )
    ) {
      return;
    }
    setDeletingPkgId(pkg.id);
    try {
      await deletePackage(pkg.id);
      showToast(`Đã xóa khoản công nợ "${pkg.serviceName}"`, 'success');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setDeletingPkgId(null);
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
      showToast(zaloFeedback(copied), copied ? 'success' : 'info');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleExportDebtCsv = () => {
    try {
      exportToCsv(
        `cong-no-amies-${today}.csv`,
        [
          'Khách hàng',
          'SĐT',
          'Loại',
          'Nội dung / Gói',
          'Ngày ghi nợ',
          'Hạn trả',
          'Tổng tiền',
          'Đã trả',
          'Còn nợ',
        ],
        allDebtItems.map(({ customer, pkg, debt }) => [
          customer.fullName,
          customer.phone,
          pkg.kind === 'debt' ? 'Ghi nợ' : 'Gói liệu trình',
          pkg.serviceName,
          pkg.purchasedAt,
          pkg.debtDueDate || '',
          pkg.totalPrice,
          pkg.paidAmount,
          debt,
        ]),
        { textColumns: [1] }
      );
      showToast('Đã xuất danh sách công nợ (CSV)', 'success');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    }
  };

  const renderDueBadge = (pkg: CustomerPackage) => {
    if (!pkg.debtDueDate) return null;
    const diff = differenceInCalendarDays(parseISO(pkg.debtDueDate), parseISO(today));
    if (diff < 0) {
      return <Badge variant="danger">Quá hạn {Math.abs(diff)} ngày</Badge>;
    }
    if (diff === 0) {
      return <Badge variant="warning">Hẹn trả hôm nay</Badge>;
    }
    return <Badge variant="neutral">Hẹn {formatDateVN(pkg.debtDueDate)}</Badge>;
  };

  return (
    <MobileShell
      title="Quản lý công nợ"
      subtitle="Tạo nợ mới, theo dõi & thu nợ"
      rightAction={
        <Button
          size="sm"
          leftIcon={<Plus className="w-4 h-4" />}
          onClick={() => setShowCreate(true)}
        >
          Tạo nợ
        </Button>
      }
    >
      {/* Summary KPI */}
      <Card className="grid grid-cols-3 gap-2 text-center bg-red-50/40 border-red-200/70">
        <div className="min-w-0">
          <p className="text-[11px] text-spa-muted">Tổng công nợ</p>
          <p className="text-base font-bold text-red-600 mt-0.5 truncate">
            {formatShortVND(totalDebt)}
          </p>
        </div>
        <div className="min-w-0">
          <p className="text-[11px] text-spa-muted">Khách đang nợ</p>
          <p className="text-base font-bold text-spa-plum mt-0.5">
            {uniqueDebtCustomerCount}
          </p>
        </div>
        <div className="min-w-0">
          <p className="text-[11px] text-spa-muted">Đến / Quá hạn</p>
          <p
            className={`text-base font-bold mt-0.5 ${
              overdueCount > 0 ? 'text-red-600' : 'text-spa-plum'
            }`}
          >
            {overdueCount}
          </p>
        </div>
      </Card>

      {/* Create CTA + Export */}
      <div className="flex flex-wrap gap-2">
        <Button
          className="flex-1 min-w-[160px]"
          leftIcon={<Plus className="w-4 h-4" />}
          onClick={() => setShowCreate(true)}
        >
          Tạo công nợ mới
        </Button>
        {allDebtItems.length > 0 && (
          <Button
            variant="outline"
            leftIcon={<Download className="w-4 h-4 text-emerald-600" />}
            onClick={handleExportDebtCsv}
          >
            Excel
          </Button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { key: 'all', label: `Tất cả (${allDebtItems.length})` },
            { key: 'due', label: `Đến/Quá hạn (${overdueCount})` },
            {
              key: 'manual',
              label: `Ghi nợ (${allDebtItems.filter((x) => x.pkg.kind === 'debt').length})`,
            },
            {
              key: 'package',
              label: `Gói liệu trình (${allDebtItems.filter((x) => x.pkg.kind !== 'debt').length})`,
            },
          ] as { key: DebtFilter; label: string }[]
        ).map((chip) => (
          <ToggleChip
            key={chip.key}
            active={filter === chip.key}
            onClick={() => setFilter(chip.key)}
          >
            {chip.label}
          </ToggleChip>
        ))}
      </div>

      <Input
        type="search"
        leftIcon={<Search className="w-4 h-4" />}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Tìm tên khách, SĐT hoặc nội dung khoản nợ..."
        aria-label="Tìm công nợ"
      />

      {allDebtItems.length === 0 ? (
        <EmptyState
          icon={<CreditCard className="w-6 h-6" />}
          title="Chưa có công nợ nào"
          description="Bấm Tạo công nợ mới để ghi nhận khách nợ dịch vụ lẻ, mỹ phẩm hoặc nợ cũ."
          action={
            <Button
              leftIcon={<Plus className="w-4 h-4" />}
              onClick={() => setShowCreate(true)}
            >
              Tạo công nợ mới
            </Button>
          }
        />
      ) : groupedByCustomer.length === 0 ? (
        <EmptyState
          icon={<Search className="w-6 h-6" />}
          title="Không có khoản nợ phù hợp"
          description="Thử đổi bộ lọc hoặc tìm với tên, SĐT khác."
        />
      ) : (
        <div className="space-y-3">
          {groupedByCustomer.map(({ customer, items, totalDebt: custDebt }) => (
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
                    {customer.phone || 'Chưa có SĐT'} • {items.length} khoản còn nợ
                  </p>
                </div>
                <Badge variant="danger">Nợ {formatVND(custDebt)}</Badge>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1 min-w-[120px] text-emerald-700"
                  disabled={!customer.phone.trim()}
                  leftIcon={<Phone className="w-4 h-4" />}
                  onClick={() => {
                    const phone = normalizePhone(customer.phone);
                    if (!phone) return showToast('Khách chưa có số điện thoại.', 'info');
                    window.location.href = `tel:${phone}`;
                  }}
                >
                  Gọi khách
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1 min-w-[120px] text-sky-700"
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
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant={pkg.kind === 'debt' ? 'warning' : 'rose'}>
                            {pkg.kind === 'debt' ? 'Ghi nợ' : 'Gói liệu trình'}
                          </Badge>
                          {renderDueBadge(pkg)}
                        </div>
                        <p className="text-xs font-semibold text-spa-plum break-words">
                          {pkg.serviceName}
                        </p>
                        <p className="text-[11px] text-spa-muted">
                          Ngày {formatDateVN(pkg.purchasedAt)} • Đã trả{' '}
                          {formatShortVND(pkg.paidAmount)}/{formatShortVND(pkg.totalPrice)}
                        </p>
                        {pkg.notes && (
                          <p className="text-xs text-spa-muted italic break-words">
                            {pkg.notes}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-xs font-bold text-red-600">
                          {formatVND(debt)}
                        </span>
                        {pkg.kind === 'debt' && (
                          <IconButton
                            label="Xóa khoản công nợ"
                            variant="danger"
                            disabled={deletingPkgId === pkg.id}
                            onClick={() => handleDeleteDebt(pkg, customer.fullName)}
                          >
                            <Trash2 className="w-4 h-4" />
                          </IconButton>
                        )}
                      </div>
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
                        className="flex-1 min-w-[140px]"
                        leftIcon={<CreditCard className="w-4 h-4" />}
                        onClick={() => setPaymentPkg(pkg)}
                      >
                        Thu một phần / Đủ
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1 min-w-[140px] text-emerald-700"
                        loading={settlingPkgId === pkg.id}
                        disabled={Boolean(settlingPkgId) && settlingPkgId !== pkg.id}
                        leftIcon={<CheckCircle2 className="w-4 h-4" />}
                        onClick={() => handleQuickSettle(pkg, customer.fullName)}
                      >
                        {settlingPkgId === pkg.id ? 'Đang lưu...' : 'Tất toán nhanh'}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}

      <CreateDebtModal open={showCreate} onClose={() => setShowCreate(false)} />

      <PaymentModal
        open={Boolean(paymentPkg)}
        pkg={paymentPkg}
        customerName={
          paymentPkg ? customerMap.get(paymentPkg.customerId)?.fullName : undefined
        }
        onClose={() => setPaymentPkg(null)}
        onConfirm={async (input) => {
          await recordPayment(input);
          showToast('Đã ghi nhận thanh toán công nợ', 'success');
        }}
      />
    </MobileShell>
  );
}
