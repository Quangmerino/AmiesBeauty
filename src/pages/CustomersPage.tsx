import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Plus, Phone, AlertTriangle, ChevronRight, Users, CreditCard } from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { Button, Input, ToggleChip } from '../components/ui/form';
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
  getEffectiveCustomerServices,
  normalizePhone,
  normalizeVietnamese,
} from '../utils/format';

type FilterType = 'all' | 'low_sessions' | 'has_debt' | 'overdue';

export function CustomersPage() {
  const { customers, packages, today, saveCustomer, recordPayment } = useApp();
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
      const hasLowSession = activePkgs.some(
        (p) => p.totalSessions - p.usedSessions > 0 && p.totalSessions - p.usedSessions <= 2
      );
      const hasOverdue = activePkgs.some(
        (p) => p.nextDueDate && diffDaysFromToday(p.nextDueDate) < 0
      );
      return {
        customer: c,
        services: getEffectiveCustomerServices(c),
        activeCount: activePkgs.length,
        indebtedPkgs,
        totalDebt,
        hasLowSession,
        hasOverdue,
      };
    });
    // `today` để tính lại "quá hạn" khi qua ngày
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customers, packages, today]);

  const debtCount = useMemo(
    () => enriched.filter((item) => item.totalDebt > 0).length,
    [enriched]
  );

  const hasQuery = query.trim().length > 0;

  const filtered = useMemo(() => {
    const q = normalizeVietnamese(query.trim());
    const digits = normalizePhone(query);
    return enriched.filter((item) => {
      if (q || digits) {
        const matchName = q ? normalizeVietnamese(item.customer.fullName).includes(q) : false;
        const matchPhone = digits ? normalizePhone(item.customer.phone).includes(digits) : false;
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
    { key: 'has_debt', label: `Còn nợ${debtCount > 0 ? ` (${debtCount})` : ''}` },
    { key: 'low_sessions', label: 'Sắp hết buổi (≤ 2)' },
    { key: 'overdue', label: 'Quá hạn chăm sóc' },
  ];

  const renderEmpty = () => {
    if (customers.length === 0) {
      return (
        <EmptyState
          icon={<Users className="w-6 h-6" />}
          title="Chưa có khách hàng nào"
          description="Thêm hồ sơ khách hàng đầu tiên để bắt đầu theo dõi gói, buổi làm và công nợ."
          action={
            <Button onClick={() => setShowAdd(true)} leftIcon={<Plus className="w-4 h-4" />}>
              Thêm khách hàng
            </Button>
          }
        />
      );
    }
    return (
      <EmptyState
        icon={<Search className="w-6 h-6" />}
        title="Không tìm thấy khách phù hợp"
        description={
          hasQuery
            ? `Không có khách nào khớp "${query.trim()}"${filter !== 'all' ? ' trong bộ lọc đang chọn' : ''}.`
            : 'Không có khách nào trong bộ lọc đang chọn.'
        }
        action={
          <div className="flex flex-wrap justify-center gap-2">
            {(hasQuery || filter !== 'all') && (
              <Button
                variant="outline"
                onClick={() => {
                  setQuery('');
                  setFilter('all');
                }}
              >
                Xóa bộ lọc
              </Button>
            )}
            <Button onClick={() => setShowAdd(true)} leftIcon={<Plus className="w-4 h-4" />}>
              Thêm khách
            </Button>
          </div>
        }
      />
    );
  };

  return (
    <MobileShell
      title="Khách hàng"
      subtitle={`${customers.length} hồ sơ khách hàng`}
      rightAction={
        <Button size="sm" onClick={() => setShowAdd(true)} leftIcon={<Plus className="w-4 h-4" />}>
          Thêm khách
        </Button>
      }
    >
      <Input
        type="search"
        aria-label="Tìm khách hàng"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Tìm theo tên, SĐT hoặc tag..."
        leftIcon={<Search className="w-4 h-4" />}
      />

      <div className="flex flex-wrap gap-2">
        {chips.map((c) => (
          <ToggleChip key={c.key} active={filter === c.key} onClick={() => setFilter(c.key)}>
            {c.label}
          </ToggleChip>
        ))}
      </div>

      {filtered.length === 0 ? (
        renderEmpty()
      ) : (
        <div className="space-y-3">
          {filtered.map(
            ({ customer, services, activeCount, indebtedPkgs, totalDebt, hasLowSession, hasOverdue }) => (
              <Card
                key={customer.id}
                onClick={() => navigate(`/customers/${customer.id}`)}
                className="space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <h3 className="text-sm font-bold text-spa-plum truncate">
                        {customer.fullName}
                      </h3>
                      {customer.allergies && (
                        <span
                          title={customer.allergies}
                          aria-label="Có lưu ý dị ứng"
                          className="text-red-500 shrink-0"
                        >
                          <AlertTriangle className="w-4 h-4" />
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-spa-muted flex items-center gap-1 mt-0.5">
                      <Phone className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{customer.phone || 'Chưa có SĐT'}</span>
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-spa-muted shrink-0 mt-1" />
                </div>

                {services.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {services.map((grp) => (
                      <Badge key={grp} variant="rose">
                        {CUSTOMER_SERVICE_GROUP_MAP[grp]?.shortLabel || grp}
                      </Badge>
                    ))}
                  </div>
                )}

                {customer.skinConditions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {customer.skinConditions.slice(0, 3).map((tag) => (
                      <Badge key={tag} variant="default" className="max-w-full">
                        <span className="truncate">{tag}</span>
                      </Badge>
                    ))}
                    {customer.skinConditions.length > 3 && (
                      <Badge variant="neutral">+{customer.skinConditions.length - 3}</Badge>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-spa-border/70">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <Badge variant="neutral">{activeCount} gói đang chạy</Badge>
                    {customer.source && (
                      <Badge variant="neutral">{CUSTOMER_SOURCE_LABELS[customer.source]}</Badge>
                    )}
                    {hasLowSession && <Badge variant="warning">Sắp hết buổi</Badge>}
                    {hasOverdue && <Badge variant="danger">Quá hạn chu kỳ</Badge>}
                    {totalDebt > 0 && (
                      <Badge variant="danger">Nợ {formatShortVND(totalDebt)}</Badge>
                    )}
                  </div>

                  {totalDebt > 0 && (
                    <Button
                      size="sm"
                      variant="success"
                      leftIcon={<CreditCard className="w-4 h-4" />}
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
                    >
                      Thu nợ
                    </Button>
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
          showToast('Đã thêm khách hàng mới', 'success');
        }}
      />

      <PaymentModal
        open={Boolean(quickPayTarget)}
        onClose={() => setQuickPayTarget(null)}
        pkg={quickPayTarget?.pkg || null}
        customerName={quickPayTarget?.customerName}
        onConfirm={async (input) => {
          await recordPayment(input);
          showToast('Đã ghi nhận thu nợ', 'success');
        }}
      />
    </MobileShell>
  );
}
