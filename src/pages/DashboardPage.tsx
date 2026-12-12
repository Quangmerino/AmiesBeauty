import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarClock,
  CalendarPlus,
  Check,
  Clock,
  CreditCard,
  Gift,
  MessageCircle,
  Phone,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { useToast } from '../components/ui/Toast';
import { useApp } from '../store/AppContext';
import {
  buildBirthdayReminders,
  buildReminders,
  type ReminderGroup,
  type ReminderItem,
} from '../services/reminderService';
import { openZaloWithBirthday, openZaloWithReminder } from '../services/zaloService';
import { downloadIcsEvent } from '../services/icsService';
import { notificationService } from '../services/notificationService';
import { addDaysISO, formatDateVN, formatShortVND, todayISO } from '../utils/format';

export function DashboardPage() {
  const {
    settings,
    customers,
    packages,
    payments,
    appointments,
    markPackageReminded,
  } = useApp();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [showReminded, setShowReminded] = useState(false);
  const [notifStatus, setNotifStatus] = useState<string>(() =>
    notificationService.isSupported() ? Notification.permission : 'unsupported'
  );

  const today = todayISO();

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

  const allReminders = useMemo(
    () => buildReminders(customers, validPackages, []),
    [customers, validPackages]
  );
  const todayAppointmentsCount = appointments.filter((a) => a.date === today && a.status === 'planned').length;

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

  const handleEnableNotifications = async () => {
    const res = await notificationService.requestPermission();
    setNotifStatus(res);
    if (res === 'granted') {
      await notificationService.send({
        title: `${settings.spaName} — Nhắc việc hôm nay`,
        body: `Có ${visibleReminders.length} khách cần nhắc lịch chăm sóc.`,
        tag: 'amies-daily-summary',
      });
      showToast('Đã bật thông báo trình duyệt');
    } else if (res === 'denied') {
      showToast('Trình duyệt đang chặn thông báo', 'error');
    }
  };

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

  const handleDownloadIcs = (item: ReminderItem) => {
    downloadIcsEvent({
      uid: item.id,
      title: `${settings.spaName}: Nhắc lịch ${item.customer.fullName}`,
      description: `Dịch vụ: ${item.pkg.serviceName} (còn ${item.remainingSessions} buổi). SĐT: ${item.customer.phone}`,
      location: settings.spaAddress,
      date: item.dueDate,
      timeSlot: '09:00',
      durationMinutes: 60,
    });
    showToast('Đã tải file lịch .ics');
  };

  const handleBirthdayZalo = async (fullName: string, phone: string) => {
    const copied = await openZaloWithBirthday({
      spaName: settings.spaName,
      customerName: fullName,
      phone,
    });
    if (copied) {
      showToast('Đã copy lời chúc sinh nhật & mở Zalo');
    }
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
                <div className="flex items-center gap-1.5">
                  <h4 className="text-sm font-bold text-spa-plum truncate">
                    {item.customer.fullName}
                  </h4>
                  {item.remindedToday && <Badge variant="success">Đã nhắc</Badge>}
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
              {item.hasConfirmedBookingOnDueDate && (
                <span className="text-emerald-700 font-semibold">Đã có lịch hẹn</span>
              )}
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
                onClick={() => handleDownloadIcs(item)}
                className="py-2 rounded-xl bg-spa-rose-soft text-spa-rose-deep border border-spa-border text-xs font-semibold flex items-center justify-center gap-1"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                <span>Lịch .ics</span>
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
    <MobileShell title={settings.spaName} subtitle="Tổng quan vận hành hôm nay">
      {/* KPI Grid */}
      <div className="grid grid-cols-2 gap-3">
        <Card onClick={() => navigate('/bookings')} className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-spa-muted">Lịch hẹn hôm nay</span>
            <CalendarClock className="w-4 h-4 text-spa-rose" />
          </div>
          <p className="text-2xl font-bold text-spa-plum">{todayAppointmentsCount}</p>
          <p className="text-[11px] text-spa-rose-deep font-medium">
            Xem lịch nhắc nội bộ →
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

        <Card onClick={() => navigate('/finance')} className="space-y-1">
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

      {/* Web Notification Toggle */}
      {notifStatus !== 'unsupported' && notifStatus !== 'granted' && (
        <Card className="flex items-center justify-between gap-3 bg-spa-rose-soft/60">
          <div className="flex items-center gap-2.5 min-w-0">
            <Bell className="w-5 h-5 text-spa-rose-deep shrink-0" />
            <p className="text-xs text-spa-plum">
              Bật thông báo trình duyệt để không bỏ lỡ lịch nhắc khách hàng.
            </p>
          </div>
          <button
            type="button"
            onClick={handleEnableNotifications}
            className="shrink-0 px-3 py-1.5 rounded-xl bg-spa-rose text-white text-xs font-semibold"
          >
            Bật ngay
          </button>
        </Card>
      )}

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
                  onClick={() => handleBirthdayZalo(customer.fullName, customer.phone)}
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
    </MobileShell>
  );
}
