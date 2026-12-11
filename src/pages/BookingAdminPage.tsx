import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarClock,
  Plus,
  SlidersHorizontal,
  Check,
  X,
  CheckCircle2,
  Phone,
  Lock,
  Unlock,
  Trash2,
  MessageCircle,
} from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { SlotCapacityModal } from '../components/booking/SlotCapacityModal';
import { AdminBookingModal } from '../components/booking/AdminBookingModal';
import { CheckinModal } from '../components/customer/CheckinModal';
import { useToast } from '../components/ui/Toast';
import { useApp } from '../store/AppContext';
import { computeDaySlots, type SlotAvailability } from '../services/slotService';
import { openZaloWithReminder } from '../services/zaloService';
import type { Booking, BookingStatus, CustomerPackage } from '../types/models';
import {
  BOOKING_STATUS_LABELS,
  addDaysISO,
  formatDateFullVN,
  formatDateVN,
  todayISO,
} from '../utils/format';

export function BookingAdminPage() {
  const {
    settings,
    services,
    customers,
    packages,
    bookings,
    slotOverrides,
    saveBooking,
    updateBookingStatus,
    deleteBooking,
    saveSlotOverride,
    checkinSession,
  } = useApp();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const today = todayISO();
  const tomorrow = addDaysISO(today, 1);

  const [selectedDate, setSelectedDate] = useState(today);
  const [editingSlot, setEditingSlot] = useState<SlotAvailability | null>(null);
  const [showAddBooking, setShowAddBooking] = useState(false);
  const [defaultSlotForAdd, setDefaultSlotForAdd] = useState<string | undefined>(undefined);
  const [checkinPkg, setCheckinPkg] = useState<CustomerPackage | null>(null);

  const pendingBookings = useMemo(
    () => bookings.filter((b) => b.status === 'pending'),
    [bookings]
  );

  const dayBookings = useMemo(
    () => bookings.filter((b) => b.date === selectedDate),
    [bookings, selectedDate]
  );

  const daySlots = useMemo(() => {
    const dayOverrides = slotOverrides.filter((o) => o.date === selectedDate);
    return computeDaySlots(selectedDate, settings, dayBookings, dayOverrides);
  }, [selectedDate, settings, dayBookings, slotOverrides]);

  const handleStatusChange = async (booking: Booking, nextStatus: BookingStatus) => {
    await updateBookingStatus(booking.id, nextStatus);
    showToast(`Đã chuyển trạng thái: ${BOOKING_STATUS_LABELS[nextStatus]}`);

    if (nextStatus === 'completed') {
      const matchedPkg = packages.find(
        (p) =>
          p.status === 'active' &&
          p.totalSessions - p.usedSessions > 0 &&
          (p.id === booking.packageId ||
            p.customerId === booking.customerId ||
            customers.some(
              (c) => c.id === p.customerId && c.phone === booking.customerPhone
            ))
      );
      if (matchedPkg) {
        setCheckinPkg(matchedPkg);
      }
    }
  };

  const handleDeleteBooking = async (booking: Booking) => {
    if (
      !window.confirm(
        `Xóa lịch hẹn của ${booking.customerName} lúc ${booking.timeSlot}?`
      )
    ) {
      return;
    }
    await deleteBooking(booking.id);
    showToast('Đã xóa lịch hẹn', 'info');
  };

  const handleZaloBooking = async (b: Booking) => {
    const copied = await openZaloWithReminder({
      spaName: settings.spaName,
      customerName: b.customerName,
      phone: b.customerPhone,
      serviceName: b.serviceName,
      dueDate: b.date,
      timeSlot: b.timeSlot,
    });
    if (copied) showToast('Đã copy tin nhắn xác nhận & mở Zalo');
  };

  const statusBadgeVariant = (status: BookingStatus) => {
    if (status === 'confirmed') return 'success';
    if (status === 'pending') return 'warning';
    if (status === 'completed') return 'rose';
    return 'neutral';
  };

  return (
    <MobileShell
      title="Lịch hẹn Spa"
      subtitle={formatDateFullVN(selectedDate)}
      rightAction={
        <button
          type="button"
          onClick={() => {
            setDefaultSlotForAdd(undefined);
            setShowAddBooking(true);
          }}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-gradient-to-r from-spa-rose to-spa-rose-deep text-white text-xs font-semibold shadow-soft"
        >
          <Plus className="w-4 h-4" />
          <span>Đặt lịch</span>
        </button>
      }
    >
      {/* Quick Date Picker */}
      <Card className="space-y-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedDate(today)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
              selectedDate === today
                ? 'bg-spa-rose text-white border-spa-rose-deep'
                : 'bg-spa-cream text-spa-plum border-spa-border'
            }`}
          >
            Hôm nay
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(tomorrow)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
              selectedDate === tomorrow
                ? 'bg-spa-rose text-white border-spa-rose-deep'
                : 'bg-spa-cream text-spa-plum border-spa-border'
            }`}
          >
            Ngày mai
          </button>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl border border-spa-border bg-white text-xs font-semibold text-spa-plum"
          />
        </div>
      </Card>

      {/* Pending Requests */}
      {pendingBookings.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-bold uppercase tracking-wider text-amber-700">
              Chờ xác nhận ({pendingBookings.length})
            </h2>
            <Badge variant="warning">Cần duyệt</Badge>
          </div>
          {pendingBookings.map((b) => (
            <Card key={b.id} className="space-y-2.5 border-amber-200 bg-amber-50/40">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-spa-plum truncate">
                    {b.customerName} • {b.customerPhone}
                  </p>
                  <p className="text-xs text-spa-muted">
                    {formatDateVN(b.date)} lúc <strong>{b.timeSlot}</strong> •{' '}
                    {b.serviceName}
                  </p>
                  {b.note && (
                    <p className="text-xs text-spa-muted italic mt-0.5">"{b.note}"</p>
                  )}
                </div>
                <Badge variant="warning">Chờ duyệt</Badge>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleStatusChange(b, 'confirmed')}
                  className="py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center justify-center gap-1"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Xác nhận</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleStatusChange(b, 'cancelled')}
                  className="py-2 rounded-xl bg-white border border-red-200 text-red-600 text-xs font-semibold flex items-center justify-center gap-1"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Từ chối</span>
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Slot Capacity Grid */}
      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <SlidersHorizontal className="w-4 h-4 text-spa-rose" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-spa-plum">
              Khung giờ & Sức chứa
            </h2>
          </div>
          <span className="text-[11px] text-spa-muted">Bấm ca để khóa / đổi chỗ</span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {daySlots.map((slot) => {
            const color =
              slot.status === 'CLOSED'
                ? 'bg-neutral-100 border-neutral-200 text-neutral-500'
                : slot.status === 'FULL'
                  ? 'bg-red-50 border-red-200 text-red-700'
                  : 'bg-spa-cream border-spa-border text-spa-plum hover:border-spa-rose';

            return (
              <button
                key={slot.timeSlot}
                type="button"
                onClick={() => setEditingSlot(slot)}
                className={`p-2.5 rounded-2xl border text-left transition-colors ${color}`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">{slot.timeSlot}</span>
                  {slot.status === 'CLOSED' ? (
                    <Lock className="w-3 h-3" />
                  ) : (
                    <Unlock className="w-3 h-3 opacity-50" />
                  )}
                </div>
                <p className="text-[11px] mt-1 font-medium">
                  {slot.status === 'CLOSED'
                    ? 'Đã khóa'
                    : `${slot.bookedCount}/${slot.maxCapacity} chỗ`}
                </p>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Bookings of Selected Day */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-bold text-spa-plum">
            Lịch ngày {formatDateVN(selectedDate)} ({dayBookings.length})
          </h2>
        </div>

        {dayBookings.length === 0 ? (
          <EmptyState
            icon={<CalendarClock className="w-6 h-6" />}
            title="Chưa có lịch hẹn trong ngày này"
            description="Bấm '+ Đặt lịch' khi khách nhắn Zalo chốt khung giờ."
            action={
              <button
                type="button"
                onClick={() => {
                  setDefaultSlotForAdd(undefined);
                  setShowAddBooking(true);
                }}
                className="px-4 py-2 rounded-xl bg-spa-rose text-white text-xs font-semibold"
              >
                + Tạo lịch hẹn
              </button>
            }
          />
        ) : (
          dayBookings.map((b) => (
            <Card key={b.id} className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div
                  onClick={() => b.customerId && navigate(`/customers/${b.customerId}`)}
                  className={`min-w-0 ${b.customerId ? 'cursor-pointer' : ''}`}
                >
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-lg bg-spa-rose-soft text-spa-rose-deep text-xs font-bold">
                      {b.timeSlot}
                    </span>
                    <h4 className="text-sm font-bold text-spa-plum truncate">
                      {b.customerName}
                    </h4>
                  </div>
                  <p className="text-xs text-spa-muted mt-1">
                    {b.serviceName}
                    {b.technicianName ? ` • KTV: ${b.technicianName}` : ''}
                  </p>
                  {b.note && (
                    <p className="text-[11px] text-spa-muted italic mt-0.5">
                      Ghi chú: {b.note}
                    </p>
                  )}
                </div>
                <Badge variant={statusBadgeVariant(b.status)}>
                  {BOOKING_STATUS_LABELS[b.status]}
                </Badge>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-spa-border/70">
                <div className="flex items-center gap-1.5">
                  <a
                    href={`tel:${b.customerPhone}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>Gọi</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => handleZaloBooking(b)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-50 text-sky-700 border border-sky-200 text-xs font-semibold"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Zalo</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {b.status === 'confirmed' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleStatusChange(b, 'completed')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-spa-rose text-white text-xs font-semibold"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Hoàn thành</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStatusChange(b, 'no_show')}
                        className="px-2 py-1.5 rounded-xl bg-neutral-100 text-neutral-600 text-[11px] font-medium"
                      >
                        Vắng
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeleteBooking(b)}
                    className="p-1.5 rounded-xl text-spa-muted hover:text-red-600 hover:bg-red-50"
                    aria-label="Xóa lịch"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </Card>
          ))
        )}
      </div>

      <SlotCapacityModal
        open={Boolean(editingSlot)}
        onClose={() => setEditingSlot(null)}
        slot={editingSlot}
        onSave={async (override) => {
          await saveSlotOverride(override);
          showToast('Đã cập nhật cấu hình ca làm việc');
        }}
      />

      <AdminBookingModal
        open={showAddBooking}
        onClose={() => setShowAddBooking(false)}
        defaultDate={selectedDate}
        defaultTimeSlot={defaultSlotForAdd}
        settings={settings}
        customers={customers}
        packages={packages}
        services={services}
        onSave={async (booking) => {
          await saveBooking(booking);
          showToast('Đã tạo lịch hẹn mới');
        }}
      />

      <CheckinModal
        open={Boolean(checkinPkg)}
        onClose={() => setCheckinPkg(null)}
        pkg={checkinPkg}
        technicians={settings.technicians}
        onConfirm={async (input) => {
          await checkinSession(input);
          showToast('Đã check-in trừ 1 buổi từ lịch hẹn');
        }}
      />
    </MobileShell>
  );
}
