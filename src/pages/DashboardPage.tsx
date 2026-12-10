import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarPlus,
  Clock,
  CreditCard,
  MessageCircle,
  Phone,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { useToast } from '../components/ui/Toast';
import { useApp } from '../store/AppContext';
import { buildReminders, type ReminderGroup, type ReminderItem } from '../services/reminderService';
import { openZaloWithReminder } from '../services/zaloService';
import { downloadIcsEvent } from '../services/icsService';
import { notificationService } from '../services/notificationService';
import { formatDateVN, formatShortVND, todayISO } from '../utils/format';

export function DashboardPage() {
  const {
    settings,
    customers,
    packages,
    bookings,
    pendingBookingsCount,
  } = useApp();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [notifStatus, setNotifStatus] = useState<string>(() =>
    notificationService.isSupported() ? Notification.permission : 'unsupported'
  );

  const today = todayISO();

  const todayBookingsCount = useMemo(
    () =>
      bookings.filter(
        (b) => b.date === today && (b.status === 'confirmed' || b.status === 'pending')
      ).length,
    [bookings, today]
  );

  const totalDebt = useMemo(
    () =>
      packages.reduce(
        (sum, p) => sum + Math.max(0, p.totalPrice - p.paidAmount),
        0
      ),
    [packages]
  );

  const reminders = useMemo(
    () => buildReminders(customers, packages, bookings),
    [customers, packages, bookings]
  );

  const grouped = useMemo(() => {
    return {
      overdue: reminders.filter((r) => r.group === 'overdue'),
      today: reminders.filter((r) => r.group === 'today'),
      upcoming: reminders.filter((r) => r.group === 'upcoming'),
    };
  }, [reminders]);

  const handleEnableNotifications = async () => {
    const res = await notificationService.requestPermission();
    setNotifStatus(res);
    if (res === 'granted') {
      await notificationService.send({
        title: `${settings.spaName} — Nhắc việc hôm nay`,
        body: `Có ${pendingBookingsCount} đơn chờ duyệt và ${reminders.length} khách cần nhắc lịch.`,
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
    if (copied) {
      showToast('Đã copy tin nhắn nhắc lịch & mở Zalo');
    }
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
          <Card key={item.id} className="space-y-2.5">
            <div
              onClick={() => navigate(`/customers/${item.customer.id}`)}
              className="flex items-start justify-between gap-2 cursor-pointer"
            >
              <div className="min-w-0">
                <h4 className="text-sm font-bold text-spa-plum truncate">
                  {item.customer.fullName}
                </h4>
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

            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-spa-border/70">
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
          </Card>
        ))}
      </div>
    );
  };

  return (
    <MobileShell title={settings.spaName} subtitle="Tổng quan & Nhắc lịch hôm nay">
      {/* KPI Grid */}
      <div className="grid grid-cols-2 gap-3">
        <Card
          onClick={() => navigate('/bookings')}
          className={`space-y-1 ${
            pendingBookingsCount > 0 ? 'border-red-200 bg-red-50/40' : ''
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-spa-muted">Chờ xác nhận</span>
            <AlertCircle
              className={`w-4 h-4 ${
                pendingBookingsCount > 0 ? 'text-red-500' : 'text-spa-muted'
              }`}
            />
          </div>
          <p className="text-2xl font-bold text-spa-plum">{pendingBookingsCount}</p>
          <p className="text-[11px] text-spa-rose-deep font-medium">
            Bấm để duyệt lịch →
          </p>
        </Card>

        <Card onClick={() => navigate('/bookings')} className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-spa-muted">Lịch hôm nay</span>
            <Clock className="w-4 h-4 text-spa-rose" />
          </div>
          <p className="text-2xl font-bold text-spa-plum">{todayBookingsCount}</p>
          <p className="text-[11px] text-spa-muted">{formatDateVN(today)}</p>
        </Card>

        <Card onClick={() => navigate('/customers')} className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-spa-muted">Cần nhắc lịch</span>
            <Bell className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-spa-plum">{reminders.length}</p>
          <p className="text-[11px] text-spa-muted">
            {grouped.overdue.length} quá hạn • {grouped.today.length} hôm nay
          </p>
        </Card>

        <Card onClick={() => navigate('/settings')} className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-spa-muted">Tổng công nợ</span>
            <CreditCard className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-xl font-bold text-red-600">
            {formatShortVND(totalDebt)}
          </p>
          <p className="text-[11px] text-spa-muted">Xem danh sách nợ →</p>
        </Card>
      </div>

      {/* Web Notification Toggle */}
      {notifStatus !== 'unsupported' && notifStatus !== 'granted' && (
        <Card className="flex items-center justify-between gap-3 bg-spa-rose-soft/60">
          <div className="flex items-center gap-2.5 min-w-0">
            <Bell className="w-5 h-5 text-spa-rose-deep shrink-0" />
            <p className="text-xs text-spa-plum">
              Bật thông báo trình duyệt để không bỏ lỡ lịch hẹn & đơn đặt mới.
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

      {/* Reminders List */}
      <div className="space-y-4">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-bold text-spa-plum">Cần nhắc hôm nay</h2>
          <span className="text-[11px] text-spa-muted">Theo chu kỳ liệu trình</span>
        </div>

        {reminders.length === 0 ? (
          <EmptyState
            icon={<Sparkles className="w-6 h-6" />}
            title="Tuyệt vời! Hôm nay không có khách quá hạn"
            description="Các khách hàng đều đang đúng chu kỳ chăm sóc."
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
