import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarClock,
  CalendarPlus,
  Check,
  Clock,
  CreditCard,
  Gift,
  Globe,
  HeartHandshake,
  MessageCircle,
  Phone,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { CustomerFormModal } from '../components/customer/CustomerFormModal';
import { QuickSaleModal } from '../components/finance/QuickSaleModal';
import { useToast } from '../components/ui/Toast';
import { useApp } from '../store/AppContext';
import {
  buildBirthdayReminders,
  buildInactiveCustomers,
  buildLowSessionReminders,
  buildReminders,
  type ReminderGroup,
  type ReminderItem,
} from '../services/reminderService';
import {
  openZaloWithBirthday,
  openZaloWithReminder,
  openZaloWithRenewal,
  openZaloWithWinback,
} from '../services/zaloService';
import { addDaysISO, formatDateVN, formatShortVND, todayISO } from '../utils/format';

function getDailyContactedKey(today: string): string {
  return `amies_contacted_${today}`;
}

function loadDailyContacted(today: string): string[] {
  try {
    const raw = localStorage.getItem(getDailyContactedKey(today));
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function DashboardPage() {
  const {
    settings,
    services,
    products,
    customers,
    packages,
    payments,
    appointments,
    markPackageReminded,
    saveCustomer,
    recordQuickSale,
  } = useApp();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const today = todayISO();
  const [showReminded, setShowReminded] = useState(false);
  const [showAddCustomer, setShowAddCustomer] = useState(false);
  const [showQuickSale, setShowQuickSale] = useState(false);
  const [contactedIds, setContactedIds] = useState<string[]>(() =>
    loadDailyContacted(today)
  );

  const markDailyContacted = (key: string) => {
    setContactedIds((prev) => {
      if (prev.includes(key)) return prev;
      const next = [...prev, key];
      try {
        localStorage.setItem(getDailyContactedKey(today), JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  const validCustomerIds = useMemo(
    () => new Set(customers.map((c) => c.id)),
    [customers]
  );

  const validPackages = useMemo(
    () => packages.filter((p) => validCustomerIds.has(p.customerId)),
    [packages, validCustomerIds]
  );

  const activePackagesCount = useMemo(
    () => validPackages.filter((p) => p.status === 'active').length,
    [validPackages]
  );

  const totalDebt = useMemo(
    () =>
      validPackages.reduce(
        (sum, p) => sum + Math.max(0, p.totalPrice - p.paidAmount),
        0
      ),
    [validPackages]
  );

  const todayIncome = useMemo(
    () =>
      payments
        .filter((p) => p.paidAt === today)
        .reduce((sum, p) => sum + p.amount, 0),
    [payments, today]
  );

  const todayAppointmentsCount = useMemo(
    () =>
      appointments.filter((a) => a.date === today && a.status === 'planned').length,
    [appointments, today]
  );

  const allReminders = useMemo(
    () => buildReminders(customers, validPackages, appointments),
    [customers, validPackages, appointments]
  );

  const visibleReminders = useMemo(
    () => (showReminded ? allReminders : allReminders.filter((r) => !r.remindedToday)),
    [allReminders, showReminded]
  );

  const remindedTodayCount = useMemo(
    () => allReminders.filter((r) => r.remindedToday).length,
    [allReminders]
  );

  const grouped = useMemo(() => {
    return {
      overdue: visibleReminders.filter((r) => r.group === 'overdue'),
      today: visibleReminders.filter((r) => r.group === 'today'),
      upcoming: visibleReminders.filter((r) => r.group === 'upcoming'),
    };
  }, [visibleReminders]);

  const birthdays = useMemo(
    () => buildBirthdayReminders(customers, 14),
    [customers]
  );

  const lowSessionList = useMemo(
    () =>
      buildLowSessionReminders(customers, validPackages)
        .filter((item) => !contactedIds.includes(`renew_${item.pkg.id}`))
        .slice(0, 5),
    [customers, validPackages, contactedIds]
  );

  const inactiveList = useMemo(
    () =>
      buildInactiveCustomers(customers, validPackages, 60)
        .filter((item) => !contactedIds.includes(`winback_${item.customer.id}`))
        .slice(0, 5),
    [customers, validPackages, contactedIds]
  );

  const handleZalo = async (item: ReminderItem) => {
    const copied = await openZaloWithReminder({
      spaName: settings.spaName,
      customerName: item.customer.fullName,
      phone: item.customer.phone,
      serviceName: item.pkg.serviceName,
      remainingSessions: item.remainingSessions,
      dueDate: item.dueDate,
    });
    await markPackageReminded(item.pkg.id);
    if (copied) {
      showToast('Đã copy tin nhắn, đánh dấu đã nhắc & mở Zalo');
    }
  };

  const handleMarkReminded = async (item: ReminderItem) => {
    await markPackageReminded(item.pkg.id);
    showToast(`Đã đánh dấu đã nhắc ${item.customer.fullName}`);
  };

  const handleSnooze3Days = async (item: ReminderItem) => {
    const nextDate = addDaysISO(today, 3);
    await markPackageReminded(item.pkg.id, nextDate);
    showToast(`Đã dời lịch nhắc sang ${formatDateVN(nextDate)}`);
  };

  const renderGroup = (
    title: string,
    group: ReminderGroup,
    items: ReminderItem[]
  ) => {
    if (items.length === 0) return null;
    const badgeVariant =
      group === 'overdue' ? 'danger' : group === 'today' ? 'warning' : 'success';

    return (
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-xs font-bold uppercase tracking-wider text-spa-muted">
            {title}
          </h3>
          <Badge variant={badgeVariant}>{items.length} khách</Badge>
        </div>
        {items.map((item) => (
          <Card
            key={item.id}
            className={`space-y-2.5 ${item.remindedToday ? 'opacity-70' : ''}`}
          >
            <div
              onClick={() => navigate(`/customers/${item.customer.id}`)}
              className="flex items-start justify-between gap-2 cursor-pointer"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h4 className="text-sm font-bold text-spa-plum truncate">
                    {item.customer.fullName}
                  </h4>
                  {item.remindedToday && <Badge variant="success">Đã nhắc</Badge>}
                  {item.hasPlannedAppointment && <Badge variant="rose">Đã có lịch</Badge>}
                </div>
                <p className="text-xs text-spa-muted truncate">
                  {item.pkg.serviceName} • Còn{' '}
                  <strong className="text-spa-rose-deep">
                    {item.remainingSessions}/{item.pkg.totalSessions} buổi
                  </strong>
                </p>
              </div>
              <Badge variant={badgeVariant}>
                {item.daysDiff < 0
                  ? `Quá ${Math.abs(item.daysDiff)} ngày`
                  : item.daysDiff === 0
                    ? 'Hôm nay'
                    : `Còn ${item.daysDiff} ngày`}
              </Badge>
            </div>

            <div className="flex items-center justify-between text-[11px] text-spa-muted">
              <span>Ngày dự kiến: {formatDateVN(item.dueDate)}</span>
            </div>

            <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-spa-border/70">
              <a
                href={`tel:${item.customer.phone}`}
                className="py-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold flex items-center justify-center gap-1"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Gọi</span>
              </a>
              <button
                type="button"
                onClick={() => handleZalo(item)}
                className="py-2 rounded-xl bg-sky-50 text-sky-700 border border-sky-200 text-xs font-semibold flex items-center justify-center gap-1"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Zalo</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  navigate(
                    `/bookings?customerId=${item.customer.id}&packageId=${item.pkg.id}&new=1`
                  )
                }
                className="py-2 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold flex items-center justify-center gap-1"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                <span>Hẹn lịch</span>
              </button>
            </div>

            {!item.remindedToday && (
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleMarkReminded(item)}
                  className="py-1.5 rounded-xl bg-spa-cream border border-spa-border text-spa-plum text-[11px] font-semibold flex items-center justify-center gap-1"
                >
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Đánh dấu đã nhắc</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSnooze3Days(item)}
                  className="py-1.5 rounded-xl bg-spa-cream border border-spa-border text-spa-muted text-[11px] font-semibold flex items-center justify-center gap-1"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Hẹn lại +3 ngày</span>
                </button>
              </div>
            )}
          </Card>
        ))}
      </div>
    );
  };

  return (
    <MobileShell
      title={settings.spaName}
      subtitle="Tổng quan vận hành hôm nay"
      showNewsShortcut
    >
      {/* KPI Grid */}
      <div className="grid grid-cols-2 gap-3">
        <Card onClick={() => navigate('/bookings')} className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-spa-muted">Lịch hẹn hôm nay</span>
            <CalendarClock className="w-4 h-4 text-spa-rose" />
          </div>
          <p className="text-2xl font-bold text-spa-plum">{todayAppointmentsCount}</p>
          <p className="text-[11px] text-spa-rose-deep font-medium">
            Mở lịch & báo thức →
          </p>
        </Card>

        <Card onClick={() => navigate('/finance')} className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-spa-muted">Thu hôm nay</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-xl font-bold text-emerald-700">
            {formatShortVND(todayIncome)}
          </p>
          <p className="text-[11px] text-spa-muted">Xem báo cáo thu chi →</p>
        </Card>

        <Card onClick={() => navigate('/customers')} className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-spa-muted">Khách hàng</span>
            <Users className="w-4 h-4 text-spa-rose" />
          </div>
          <p className="text-2xl font-bold text-spa-plum">{customers.length}</p>
          <p className="text-[11px] text-spa-muted">
            {activePackagesCount} gói đang chạy
          </p>
        </Card>

        <Card onClick={() => navigate('/finance?tab=debt')} className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-spa-muted">Tổng công nợ</span>
            <CreditCard className="w-4 h-4 text-red-500" />
          </div>
          <p className="text-xl font-bold text-red-600">
            {formatShortVND(totalDebt)}
          </p>
          <p className="text-[11px] text-spa-muted">Quản lý & thu nợ →</p>
        </Card>
      </div>

      {/* UX1: Quick Actions Bar */}
      <div className="grid grid-cols-4 gap-2">
        <button
          type="button"
          onClick={() => navigate('/bookings?new=1')}
          className="p-2.5 rounded-2xl bg-white border border-spa-border shadow-sm flex flex-col items-center justify-center gap-1 active:scale-95 transition-transform"
        >
          <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
            <CalendarPlus className="w-4 h-4" />
          </div>
          <span className="text-[11px] font-semibold text-spa-plum">+ Lịch hẹn</span>
        </button>

        <button
          type="button"
          onClick={() => setShowAddCustomer(true)}
          className="p-2.5 rounded-2xl bg-white border border-spa-border shadow-sm flex flex-col items-center justify-center gap-1 active:scale-95 transition-transform"
        >
          <div className="w-8 h-8 rounded-xl bg-spa-rose-soft text-spa-rose-deep flex items-center justify-center">
            <UserPlus className="w-4 h-4" />
          </div>
          <span className="text-[11px] font-semibold text-spa-plum">+ Khách</span>
        </button>

        <button
          type="button"
          onClick={() => setShowQuickSale(true)}
          className="p-2.5 rounded-2xl bg-white border border-spa-border shadow-sm flex flex-col items-center justify-center gap-1 active:scale-95 transition-transform"
        >
          <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <ShoppingBag className="w-4 h-4" />
          </div>
          <span className="text-[11px] font-semibold text-spa-plum">+ Thu lẻ</span>
        </button>

        <button
          type="button"
          onClick={() => navigate('/catalog')}
          className="p-2.5 rounded-2xl bg-white border border-spa-border shadow-sm flex flex-col items-center justify-center gap-1 active:scale-95 transition-transform"
        >
          <div className="w-8 h-8 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
            <Globe className="w-4 h-4" />
          </div>
          <span className="text-[11px] font-semibold text-spa-plum">Web SP/DV</span>
        </button>
      </div>

      {/* Upcoming Birthdays */}
      {birthdays.length > 0 && (
        <Card className="space-y-2.5 bg-gradient-to-br from-rose-50/70 to-amber-50/50 border-rose-200/70">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Gift className="w-4 h-4 text-spa-rose-deep" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-spa-plum">
                Sinh nhật sắp tới ({birthdays.length})
              </h2>
            </div>
            <Badge variant="rose">Trong 14 ngày</Badge>
          </div>
          <div className="space-y-2">
            {birthdays.map(({ customer, daysUntil, dayMonthLabel }) => (
              <div
                key={customer.id}
                className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white/90 border border-spa-border"
              >
                <div
                  onClick={() => navigate(`/customers/${customer.id}`)}
                  className="min-w-0 cursor-pointer"
                >
                  <p className="text-xs font-bold text-spa-plum truncate">
                    {customer.fullName}
                  </p>
                  <p className="text-[11px] text-spa-muted">
                    Ngày {dayMonthLabel} •{' '}
                    <strong className="text-spa-rose-deep">
                      {daysUntil === 0 ? 'Hôm nay!' : `Còn ${daysUntil} ngày`}
                    </strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const copied = await openZaloWithBirthday({
                      spaName: settings.spaName,
                      customerName: customer.fullName,
                      phone: customer.phone,
                    });
                    if (copied) showToast('Đã copy lời chúc sinh nhật & mở Zalo');
                  }}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-50 text-sky-700 border border-sky-200 text-xs font-semibold"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Chúc Zalo</span>
                </button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Reminders List */}
      <div className="space-y-4">
        <div className="flex items-center justify-between px-1">
          <div>
            <h2 className="text-sm font-bold text-spa-plum">
              Cần nhắc hôm nay ({visibleReminders.length})
            </h2>
            <span className="text-[11px] text-spa-muted">Theo chu kỳ liệu trình</span>
          </div>
          {remindedTodayCount > 0 && (
            <button
              type="button"
              onClick={() => setShowReminded((v) => !v)}
              className="text-[11px] font-semibold text-spa-rose-deep hover:underline"
            >
              {showReminded
                ? 'Ẩn khách đã nhắc'
                : `Hiện ${remindedTodayCount} đã nhắc`}
            </button>
          )}
        </div>

        {visibleReminders.length === 0 ? (
          <EmptyState
            icon={<Sparkles className="w-6 h-6" />}
            title="Tuyệt vời! Hôm nay không còn khách cần nhắc"
            description={
              remindedTodayCount > 0
                ? `Bạn đã nhắc ${remindedTodayCount} khách trong hôm nay.`
                : 'Các khách hàng đều đang đúng chu kỳ chăm sóc.'
            }
          />
        ) : (
          <div className="space-y-4">
            {renderGroup('Quá hạn chu kỳ', 'overdue', grouped.overdue)}
            {renderGroup('Đến hạn hôm nay', 'today', grouped.today)}
            {renderGroup('Sắp tới trong 3 ngày', 'upcoming', grouped.upcoming)}
          </div>
        )}
      </div>

      {/* F1 + LG2: Renewal Opportunities (Low Sessions <= 2) */}
      {lowSessionList.length > 0 && (
        <Card className="space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <RefreshCw className="w-4 h-4 text-amber-600" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-spa-plum">
                Sắp hết gói — Gợi ý gia hạn ({lowSessionList.length})
              </h2>
            </div>
            <Badge variant="warning">≤ 2 buổi</Badge>
          </div>
          <div className="space-y-2">
            {lowSessionList.map(({ customer, pkg, remainingSessions }) => (
              <div
                key={pkg.id}
                className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-spa-cream border border-spa-border"
              >
                <div
                  onClick={() => navigate(`/customers/${customer.id}`)}
                  className="min-w-0 cursor-pointer"
                >
                  <p className="text-xs font-bold text-spa-plum truncate">
                    {customer.fullName}
                  </p>
                  <p className="text-[11px] text-spa-muted truncate">
                    {pkg.serviceName} • Còn <strong>{remainingSessions} buổi</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const copied = await openZaloWithRenewal({
                      spaName: settings.spaName,
                      customerName: customer.fullName,
                      phone: customer.phone,
                      serviceName: pkg.serviceName,
                      remainingSessions,
                    });
                    markDailyContacted(`renew_${pkg.id}`);
                    if (copied) showToast('Đã copy tin nhắn gia hạn & mở Zalo');
                  }}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-50 text-sky-700 border border-sky-200 text-xs font-semibold"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Gia hạn</span>
                </button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* F1 + LG2: Win-back Inactive Customers (> 60 days) */}
      {inactiveList.length > 0 && (
        <Card className="space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <HeartHandshake className="w-4 h-4 text-spa-rose" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-spa-plum">
                Lâu chưa quay lại ({inactiveList.length})
              </h2>
            </div>
            <Badge variant="neutral">&gt; 60 ngày</Badge>
          </div>
          <div className="space-y-2">
            {inactiveList.map(({ customer, daysSinceLastVisit }) => (
              <div
                key={customer.id}
                className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-spa-cream border border-spa-border"
              >
                <div
                  onClick={() => navigate(`/customers/${customer.id}`)}
                  className="min-w-0 cursor-pointer"
                >
                  <p className="text-xs font-bold text-spa-plum truncate">
                    {customer.fullName}
                  </p>
                  <p className="text-[11px] text-spa-muted">
                    {daysSinceLastVisit} ngày chưa ghé spa
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const copied = await openZaloWithWinback({
                      spaName: settings.spaName,
                      customerName: customer.fullName,
                      phone: customer.phone,
                    });
                    markDailyContacted(`winback_${customer.id}`);
                    if (copied) showToast('Đã copy tin nhắn chăm sóc & mở Zalo');
                  }}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-50 text-sky-700 border border-sky-200 text-xs font-semibold"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Hỏi thăm</span>
                </button>
              </div>
            ))}
          </div>
        </Card>
      )}

      <CustomerFormModal
        open={showAddCustomer}
        onClose={() => setShowAddCustomer(false)}
        existingCustomers={customers}
        onSave={async (c) => {
          await saveCustomer(c);
          showToast('Đã thêm khách hàng mới');
          navigate(`/customers/${c.id}`);
        }}
      />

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
    </MobileShell>
  );
}
