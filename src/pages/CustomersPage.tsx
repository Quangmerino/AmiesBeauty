import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Plus,
  Phone,
  AlertTriangle,
  ChevronRight,
  Users,
  CreditCard,
} from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { CustomerFormModal } from '../components/customer/CustomerFormModal';
import { PaymentModal } from '../components/customer/PaymentModal';
import { useToast } from '../components/ui/Toast';
import { useApp } from '../store/AppContext';
import type { CustomerPackage } from '../types/models';
import {
  CUSTOMER_SERVICE_GROUP_MAP,
  CUSTOMER_SOURCE_LABELS,
  diffDaysFromToday,
  formatShortVND,
  normalizePhone,
  normalizeVietnamese,
} from '../utils/format';

type FilterType = 'all' | 'low_sessions' | 'has_debt' | 'overdue';

export function CustomersPage() {
  const { customers, packages, saveCustomer, recordPayment } = useApp();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterType>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [quickPayTarget, setQuickPayTarget] = useState<{
    pkg: CustomerPackage;
    customerName: string;
  } | null>(null);

  const enriched = useMemo(() => {
    return customers.map((c) => {
      const custPkgs = packages.filter((p) => p.customerId === c.id);
      const activePkgs = custPkgs.filter((p) => p.status === 'active');
      const indebtedPkgs = custPkgs.filter((p) => p.totalPrice - p.paidAmount > 0);
      const totalDebt = indebtedPkgs.reduce(
        (sum, p) => sum + Math.max(0, p.totalPrice - p.paidAmount),
        0
      );
      const minRemaining = activePkgs.reduce(
        (min, p) => Math.min(min, Math.max(0, p.totalSessions - p.usedSessions)),
        Infinity
      );
      const hasLowSession = activePkgs.some(
        (p) => p.totalSessions - p.usedSessions > 0 && p.totalSessions - p.usedSessions <= 2
      );
      const hasOverdue = activePkgs.some(
        (p) => p.nextDueDate && diffDaysFromToday(p.nextDueDate) < 0
      );
      return {
        customer: c,
        activeCount: activePkgs.length,
        indebtedPkgs,
        totalDebt,
        minRemaining: minRemaining === Infinity ? null : minRemaining,
        hasLowSession,
        hasOverdue,
      };
    });
  }, [customers, packages]);

  const debtCount = useMemo(
    () => enriched.filter((item) => item.totalDebt > 0).length,
    [enriched]
  );

  const filtered = useMemo(() => {
    const q = normalizeVietnamese(query);
    const digits = normalizePhone(query);
    return enriched.filter((item) => {
      if (q || digits) {
        const matchName = q ? normalizeVietnamese(item.customer.fullName).includes(q) : false;
        const matchPhone = digits
          ? normalizePhone(item.customer.phone).includes(digits)
          : false;
        const matchTag = q
          ? item.customer.skinConditions.some((t) => normalizeVietnamese(t).includes(q))
          : false;
        if (!matchName && !matchPhone && !matchTag) return false;
      }
      if (filter === 'low_sessions') return item.hasLowSession;
      if (filter === 'has_debt') return item.totalDebt > 0;
      if (filter === 'overdue') return item.hasOverdue;
      return true;
    });
  }, [enriched, query, filter]);

  const chips: { key: FilterType; label: string }[] = [
    { key: 'all', label: `Tất cả (${customers.length})` },
    { key: 'has_debt', label: `Đang còn nợ${debtCount > 0 ? ` (${debtCount})` : ''}` },
    { key: 'low_sessions', label: 'Sắp hết buổi (≤ 2)' },
    { key: 'overdue', label: 'Quá hạn chăm sóc' },
  ];

  return (
    <MobileShell
      title="Khách hàng"
      subtitle={`${customers.length} hồ sơ khách hàng`}
      rightAction={
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-gradient-to-r from-spa-rose to-spa-rose-deep text-white text-xs font-semibold shadow-soft"
        >
          <Plus className="w-4 h-4" />
          <span>Thêm khách</span>
        </button>
      }
    >
      <div className="relative">
        <Search className="w-4 h-4 text-spa-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm theo tên, SĐT hoặc tag..."
          className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white border border-spa-border text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
        />
      </div>

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {chips.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => setFilter(c.key)}
            className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
              filter === c.key
                ? 'bg-spa-rose text-white border-spa-rose-deep'
                : 'bg-white text-spa-muted border-spa-border'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Users className="w-6 h-6" />}
          title="Không tìm thấy khách hàng"
          description="Thử đổi từ khóa tìm kiếm hoặc thêm hồ sơ khách hàng mới."
          action={
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="px-4 py-2 rounded-xl bg-spa-rose text-white text-xs font-semibold"
            >
              + Thêm khách hàng
            </button>
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map(
            ({ customer, activeCount, indebtedPkgs, totalDebt, hasLowSession, hasOverdue }) => (
              <Card
                key={customer.id}
                onClick={() => navigate(`/customers/${customer.id}`)}
                className="space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-spa-plum truncate">
                        {customer.fullName}
                      </h3>
                      {customer.allergies && (
                        <span title={customer.allergies} className="text-red-500 shrink-0">
                          <AlertTriangle className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-spa-muted flex items-center gap-1 mt-0.5">
                      <Phone className="w-3 h-3" />
                      <span>{customer.phone}</span>
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-spa-muted shrink-0 mt-1" />
                </div>

                {customer.serviceGroups && customer.serviceGroups.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {customer.serviceGroups.map((grp) => (
                      <Badge key={grp} variant="rose">
                        {CUSTOMER_SERVICE_GROUP_MAP[grp]?.shortLabel || grp}
                      </Badge>
                    ))}
                  </div>
                )}

                {customer.skinConditions.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {customer.skinConditions.slice(0, 3).map((tag) => (
                      <Badge key={tag} variant="default">
                        {tag}
                      </Badge>
                    ))}
                    {customer.skinConditions.length > 3 && (
                      <Badge variant="neutral">+{customer.skinConditions.length - 3}</Badge>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-spa-border/70">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <Badge variant="neutral">{activeCount} gói đang chạy</Badge>
                    {customer.source && (
                      <Badge variant="neutral">
                        {CUSTOMER_SOURCE_LABELS[customer.source]}
                      </Badge>
                    )}
                    {hasLowSession && <Badge variant="warning">Sắp hết buổi</Badge>}
                    {hasOverdue && <Badge variant="danger">Quá hạn chu kỳ</Badge>}
                    {totalDebt > 0 && (
                      <Badge variant="danger">Nợ {formatShortVND(totalDebt)}</Badge>
                    )}
                  </div>

                  {totalDebt > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (indebtedPkgs.length === 1) {
                          setQuickPayTarget({
                            pkg: indebtedPkgs[0],
                            customerName: customer.fullName,
                          });
                        } else {
                          navigate(`/customers/${customer.id}?tab=payments`);
                        }
                      }}
                      className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold shadow-sm"
                    >
                      <CreditCard className="w-3 h-3" />
                      <span>Thu nợ</span>
                    </button>
                  )}
                </div>
              </Card>
            )
          )}
        </div>
      )}

      <CustomerFormModal
        open={showAdd}
        onClose={() => setShowAdd(false)}
        existingCustomers={customers}
        onSave={async (c) => {
          await saveCustomer(c);
          showToast('Đã thêm khách hàng mới');
        }}
      />

      <PaymentModal
        open={Boolean(quickPayTarget)}
        onClose={() => setQuickPayTarget(null)}
        pkg={quickPayTarget?.pkg || null}
        customerName={quickPayTarget?.customerName}
        onConfirm={async (input) => {
          await recordPayment(input);
          showToast('Đã ghi nhận thu nợ');
        }}
      />
    </MobileShell>
  );
}
