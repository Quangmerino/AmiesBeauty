import { useEffect, useMemo, useState } from 'react';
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
import { Button } from '../components/ui/form';
import { CustomerFormModal } from '../components/customer/CustomerFormModal';
import { QuickSaleModal } from '../components/finance/QuickSaleModal';
import { CreateDebtModal } from '../components/finance/CreateDebtModal';
import { useToast } from '../components/ui/Toast';
import { useApp } from '../store/AppContext';
import {
  buildBirthdayReminders,
  buildInactiveCustomers,
  buildLowSessionReminders,
  buildReminders,
  countDueToday,
  type ReminderGroup,
  type ReminderItem,
} from '../services/reminderService';
import {
  openZaloWithBirthday,
  openZaloWithReminder,
  openZaloWithRenewal,
  openZaloWithWinback,
} from '../services/zaloService';
import { addDaysISO, formatDateVN, formatShortVND } from '../utils/format';
import { getFriendlyErrorMessage } from '../utils/errors';

const CONTACTED_PREFIX = 'amies_contacted_';

function getDailyContactedKey(today: string): string {
  return `${CONTACTED_PREFIX}${today}`;
}

function loadDailyContacted(today: string): string[] {
  try {
    const raw = localStorage.getItem(getDailyContactedKey(today));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as string[]) : [];
  } catch {
    return [];
  }
}

/** Xóa các key "đã liên hệ" của những ngày cũ */
function pruneOldContactedKeys(today: string): void {
  try {
    const keep = getDailyContactedKey(today);
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(CONTACTED_PREFIX) && key !== keep) toRemove.push(key);
    }
    toRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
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
    today,
    markPackageReminded,
    saveCustomer,
    recordQuickSale,
  } = useApp();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [showReminded, setShowReminded] = useState(false);
  const [showAddCustomer, setShowAddCustomer] = useState(false);
  const [showQuickSale, setShowQuickSale] = useState(false);
  const [showCreateDebt, setShowCreateDebt] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [contactedIds, setContactedIds] = useState<string[]>(() => loadDailyContacted(today));

  // L21: khi qua ngày (today trong context đổi) → nạp lại danh sách đã liên hệ + dọn key cũ
  useEffect(() => {
    pruneOldContactedKeys(today);
    setContactedIds(loadDailyContacted(today));
  }, [today]);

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

  const validCustomerIds = useMemo(() => new Set(customers.map((c) => c.id)), [customers]);

  const validPackages = useMemo(
    () => packages.filter((p) => validCustomerIds.has(p.customerId)),
    [packages, validCustomerIds]
  );

  const activePackagesCount = useMemo(
    () => validPackages.filter((p) => p.kind !== 'debt' && p.status === 'active').length,
    [validPackages]
  );

  const totalDebt = useMemo(
    () => validPackages.reduce((sum, p) => sum + Math.max(0, p.totalPrice - p.paidAmount), 0),
    [validPackages]
  );

  const todayIncome = useMemo(
    () => payments.filter((p) => p.paidAt === today).reduce((sum, p) => sum + p.amount, 0),
    [payments, today]
  );

  const todayAppointmentsCount = useMemo(
    () => appointments.filter((a) => a.date === today && a.status === 'planned').length,
    [appointments, today]
  );

  const allReminders = useMemo(
    () => buildReminders(customers, validPackages, appointments, today),
    [customers, validPackages, appointments, today]
  );

  // L20: cùng bộ đếm với badge tab "Tổng quan"
  const dueTodayCount = useMemo(
    () => countDueToday(customers, validPackages, today),
    [customers, validPackages, today]
  );

  const pendingReminders = useMemo(
    () => allReminders.filter((r) => !r.remindedToday),
    [allReminders]
  );

  const visibleReminders = showReminded ? allReminders : pendingReminders;

  const remindedTodayCount = allReminders.length - pendingReminders.length;

  const grouped = useMemo(
    () => ({
      overdue: visibleReminders.filter((r) => r.group === 'overdue'),
      today: visibleReminders.filter((r) => r.group === 'today'),
      upcoming: visibleReminders.filter((r) => r.group === 'upcoming'),
    }),
    [visibleReminders]
  );

  const birthdays = useMemo(
    () => buildBirthdayReminders(customers, 14, today),
    [customers, today]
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
      buildInactiveCustomers(customers, validPackages, 60, today)
        .filter((item) => !contactedIds.includes(`winback_${item.customer.id}`))
        .slice(0, 5),
    [customers, validPackages, contactedIds, today]
  );

  const runAction = async (key: string, fn: () => Promise<void>) => {
    if (busyKey) return;
    setBusyKey(key);
    try {
      await fn();
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleZalo = (item: ReminderItem) =>
    runAction(`zalo_${item.id}`, async () => {
      // openZalo mở cửa sổ đồng bộ trước khi await để iOS không chặn popup
      const copiedPromise = openZaloWithReminder({
        spaName: settings.spaName,
        customerName: item.customer.fullName,
        phone: item.customer.phone,
        serviceName: item.pkg.serviceName,
        remainingSessions: item.remainingSessions,
        dueDate: item.dueDate,
      });
      const copied = await copiedPromise;
      await markPackageReminded(item.pkg.id);
      showToast(
        copied
          ? 'Đã copy tin nhắn, đánh dấu đã nhắc & mở Zalo'
          : 'Đã mở Zalo & đánh dấu đã nhắc (chưa copy được tin nhắn)',
        copied ? 'success' : 'info'
      );
    });

  const handleMarkReminded = (item: ReminderItem) =>
    runAction(`mark_${item.id}`, async () => {
      await markPackageReminded(item.pkg.id);
      showToast(`Đã đánh dấu đã nhắc ${item.customer.fullName}`);
    });

  // L13: tạm ẩn bằng snoozedUntil, không đổi ngày hẹn thật của gói
  const handleSnooze3Days = (item: ReminderItem) =>
    runAction(`snooze_${item.id}`, async () => {
      const until = addDaysISO(today, 3);
      await markPackageReminded(item.pkg.id, until);
      showToast(`Đã tạm ẩn, sẽ nhắc lại ngày ${formatDateVN(until)}`);
    });

  const renderGroup = (title: string, group: ReminderGroup, items: ReminderItem[]) => {
    if (items.length === 0) return null;
    const badgeVariant =
      group === 'overdue' ? 'danger' : group === 'today' ? 'warning' : 'success';

    return (
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 px-1">
          <h3 className="text-xs font-bold uppercase tracking-wider text-spa-muted">{title}</h3>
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
                  <h4 className="text-sm font-bold text-spa-plum break-words">
                    {item.customer.fullName}
                  </h4>
                  {item.remindedToday && <Badge variant="success">Đã nhắc</Badge>}
                  {item.hasPlannedAppointment && <Badge variant="rose">Đã có lịch</Badge>}
                </div>
                <p className="text-xs text-spa-muted break-words">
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

            <p className="text-xs text-spa-muted">Ngày dự kiến: {formatDateVN(item.dueDate)}</p>

            <div className="flex flex-wrap gap-2 pt-2 border-t border-spa-border/70">
              <Button
                size="sm"
                variant="outline"
                leftIcon={<Phone className="w-4 h-4 text-emerald-600" />}
                onClick={() => {
                  window.location.href = `tel:${item.customer.phone}`;
                }}
              >
                Gọi
              </Button>
              <Button
                size="sm"
                variant="outline"
                leftIcon={<MessageCircle className="w-4 h-4 text-sky-600" />}
                loading={busyKey === `zalo_${item.id}`}
                onClick={() => handleZalo(item)}
              >
                Zalo
              </Button>
              <Button
                size="sm"
                variant="soft"
                leftIcon={<CalendarPlus className="w-4 h-4" />}
                onClick={() =>
                  navigate(
                    `/bookings?customerId=${item.customer.id}&packageId=${item.pkg.id}&new=1`
                  )
                }
              >
                Hẹn lịch
              </Button>
            </div>

            {!item.remindedToday && (
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  leftIcon={<Check className="w-4 h-4 text-emerald-600" />}
                  loading={busyKey === `mark_${item.id}`}
                  onClick={() => handleMarkReminded(item)}
                >
                  Đã nhắc
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  leftIcon={<Clock className="w-4 h-4" />}
                  loading={busyKey === `snooze_${item.id}`}
                  onClick={() => handleSnooze3Days(item)}
                >
                  Hẹn lại +3 ngày
                </Button>
              </div>
            )}
          </Card>
        ))}
      </div>
    );
  };

  const quickActions = [
    {
      key: 'appt',
      label: '+ Lịch hẹn',
      icon: <CalendarPlus className="w-5 h-5" />,
      tone: 'bg-amber-50 text-amber-700',
      onClick: () => navigate('/bookings?new=1'),
    },
    {
      key: 'cust',
      label: '+ Khách',
      icon: <UserPlus className="w-5 h-5" />,
      tone: 'bg-spa-rose-soft text-spa-rose-deep',
      onClick: () => setShowAddCustomer(true),
    },
    {
      key: 'sale',
      label: '+ Thu lẻ',
      icon: <ShoppingBag className="w-5 h-5" />,
      tone: 'bg-emerald-50 text-emerald-700',
      onClick: () => setShowQuickSale(true),
    },
    {
      key: 'new_debt',
      label: '+ Công nợ',
      icon: <CreditCard className="w-5 h-5" />,
      tone: 'bg-red-50 text-red-600',
      onClick: () => setShowCreateDebt(true),
    },
    {
      key: 'debts',
      label: 'Quản lý nợ',
      icon: <CreditCard className="w-5 h-5" />,
      tone: 'bg-rose-50 text-rose-700',
      onClick: () => navigate('/debts'),
    },
    {
      key: 'web',
      label: 'Web SP/DV',
      icon: <Globe className="w-5 h-5" />,
      tone: 'bg-sky-50 text-sky-700',
      onClick: () => navigate('/catalog'),
    },
  ];

  return (
    <MobileShell title={settings.spaName} subtitle="Tổng quan vận hành hôm nay" showNewsShortcut>
      {/* KPI Grid */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
        <Card onClick={() => navigate('/bookings')} className="space-y-1 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-medium text-spa-muted">Lịch hẹn hôm nay</span>
            <CalendarClock className="w-4 h-4 text-spa-rose shrink-0" />
          </div>
          <p className="text-2xl font-bold text-spa-plum">{todayAppointmentsCount}</p>
          <p className="text-xs text-spa-rose-deep font-medium">Mở lịch →</p>
        </Card>

        <Card onClick={() => navigate('/finance')} className="space-y-1 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-medium text-spa-muted">Thu hôm nay</span>
            <TrendingUp className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <p className="text-xl font-bold text-emerald-700 truncate">
            {formatShortVND(todayIncome)}
          </p>
          <p className="text-xs text-spa-muted">Xem thu chi →</p>
        </Card>

        <Card onClick={() => navigate('/customers')} className="space-y-1 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-medium text-spa-muted">Khách hàng</span>
            <Users className="w-4 h-4 text-spa-rose shrink-0" />
          </div>
          <p className="text-2xl font-bold text-spa-plum">{customers.length}</p>
          <p className="text-xs text-spa-muted">{activePackagesCount} gói đang chạy</p>
        </Card>

        <Card onClick={() => navigate('/debts')} className="space-y-1 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-medium text-spa-muted">Tổng công nợ</span>
            <CreditCard className="w-4 h-4 text-red-500 shrink-0" />
          </div>
          <p className="text-xl font-bold text-red-600 truncate">{formatShortVND(totalDebt)}</p>
          <p className="text-xs text-spa-muted">Quản lý &amp; tạo nợ →</p>
        </Card>
      </div>

      {/* UX1: Quick Actions Bar */}
      <div className="grid grid-cols-2 min-[340px]:grid-cols-3 gap-2">
        {quickActions.map((qa) => (
          <button
            key={qa.key}
            type="button"
            onClick={qa.onClick}
            className="min-h-[72px] min-w-0 p-2 rounded-2xl bg-white border border-spa-border shadow-sm flex flex-col items-center justify-center gap-1 active:scale-95 transition-transform"
          >
            <span className={`w-9 h-9 rounded-xl flex items-center justify-center ${qa.tone}`}>
              {qa.icon}
            </span>
            <span className="text-xs font-semibold text-spa-plum leading-tight text-center">
              {qa.label}
            </span>
          </button>
        ))}
      </div>

      {/* Upcoming Birthdays */}
      {birthdays.length > 0 && (
        <Card className="space-y-2.5 bg-gradient-to-br from-rose-50/70 to-amber-50/50 border-rose-200/70">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Gift className="w-4 h-4 text-spa-rose-deep shrink-0" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-spa-plum">
                Sinh nhật sắp tới ({birthdays.length})
              </h2>
            </div>
            <Badge variant="rose">14 ngày</Badge>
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
                  <p className="text-sm font-bold text-spa-plum truncate">{customer.fullName}</p>
                  <p className="text-xs text-spa-muted">
                    Ngày {dayMonthLabel} •{' '}
                    <strong className="text-spa-rose-deep">
                      {daysUntil === 0 ? 'Hôm nay!' : `Còn ${daysUntil} ngày`}
                    </strong>
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="shrink-0"
                  leftIcon={<MessageCircle className="w-4 h-4 text-sky-600" />}
                  onClick={() =>
                    runAction(`bday_${customer.id}`, async () => {
                      const copied = await openZaloWithBirthday({
                        spaName: settings.spaName,
                        customerName: customer.fullName,
                        phone: customer.phone,
                      });
                      showToast(
                        copied ? 'Đã copy lời chúc sinh nhật & mở Zalo' : 'Đã mở Zalo',
                        copied ? 'success' : 'info'
                      );
                    })
                  }
                >
                  Chúc
                </Button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Reminders List */}
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-2 px-1">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-spa-plum">
              Cần nhắc ({pendingReminders.length})
            </h2>
            <span className="text-xs text-spa-muted">
              Hôm nay: <strong className="text-spa-rose-deep">{dueTodayCount}</strong> · theo chu kỳ
              liệu trình
            </span>
          </div>
          {remindedTodayCount > 0 && (
            <Button size="sm" variant="ghost" onClick={() => setShowReminded((v) => !v)}>
              {showReminded ? 'Ẩn đã nhắc' : `Hiện ${remindedTodayCount} đã nhắc`}
            </Button>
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
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <RefreshCw className="w-4 h-4 text-amber-600 shrink-0" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-spa-plum">
                Sắp hết gói ({lowSessionList.length})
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
                  <p className="text-sm font-bold text-spa-plum truncate">{customer.fullName}</p>
                  <p className="text-xs text-spa-muted truncate">
                    {pkg.serviceName} • Còn <strong>{remainingSessions} buổi</strong>
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="shrink-0"
                  leftIcon={<MessageCircle className="w-4 h-4 text-sky-600" />}
                  onClick={() =>
                    runAction(`renew_${pkg.id}`, async () => {
                      const copied = await openZaloWithRenewal({
                        spaName: settings.spaName,
                        customerName: customer.fullName,
                        phone: customer.phone,
                        serviceName: pkg.serviceName,
                        remainingSessions,
                      });
                      markDailyContacted(`renew_${pkg.id}`);
                      showToast(
                        copied ? 'Đã copy tin nhắn gia hạn & mở Zalo' : 'Đã mở Zalo',
                        copied ? 'success' : 'info'
                      );
                    })
                  }
                >
                  Gia hạn
                </Button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* F1 + LG2: Win-back Inactive Customers (> 60 days) */}
      {inactiveList.length > 0 && (
        <Card className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <HeartHandshake className="w-4 h-4 text-spa-rose shrink-0" />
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
                  <p className="text-sm font-bold text-spa-plum truncate">{customer.fullName}</p>
                  <p className="text-xs text-spa-muted">{daysSinceLastVisit} ngày chưa ghé spa</p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="shrink-0"
                  leftIcon={<MessageCircle className="w-4 h-4 text-sky-600" />}
                  onClick={() =>
                    runAction(`winback_${customer.id}`, async () => {
                      const copied = await openZaloWithWinback({
                        spaName: settings.spaName,
                        customerName: customer.fullName,
                        phone: customer.phone,
                      });
                      markDailyContacted(`winback_${customer.id}`);
                      showToast(
                        copied ? 'Đã copy tin nhắn chăm sóc & mở Zalo' : 'Đã mở Zalo',
                        copied ? 'success' : 'info'
                      );
                    })
                  }
                >
                  Hỏi thăm
                </Button>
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
        }}
        onAfterSave={(c) => navigate(`/customers/${c.id}`)}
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

      <CreateDebtModal open={showCreateDebt} onClose={() => setShowCreateDebt(false)} />
    </MobileShell>
  );
}
