import { useMemo, useState } from 'react';
import {
  CalendarClock,
  Plus,
  Link2,
  SlidersHorizontal,
  Check,
  X,
  CheckCircle2,
  Phone,
  Lock,
  Unlock,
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
import type { Booking, BookingStatus, CustomerPackage } from '../types/models';
import {
  BOOKING_STATUS_LABELS,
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
    saveSlotOverride,
    checkinSession,
  } = useApp();
  const { showToast } = useToast();

  const [selectedDate, setSelectedDate] = useState(todayISO());
  const [editingSlot, setEditingSlot] = useState<SlotAvailability | null>(null);
  const [showAddBooking, setShowAddBooking] = useState(false);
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

  const handleCopyBookingLink = async () => {
    const baseUrl = window.location.href.split('#')[0];
    const link = `${baseUrl}#/book`;
    try {
      await navigator.clipboard.writeText(link);
      showToast('Đã copy link đặt lịch gửi cho khách');
    } catch {
      showToast(link, 'info');
    }
  };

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

  const statusBadgeVariant = (status: BookingStatus) => {
    if (status === 'confirmed') return 'success';
    if (status === 'pending') return 'warning';
    if (status === 'completed') return 'rose';
    return 'neutral';
  };

  return (
    <MobileShell
      title="Đặt lịch & Ca làm việc"
      subtitle="Quản lý sức chứa theo KTV"
      rightAction={
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleCopyBookingLink}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-spa-border text-xs font-medium text-spa-plum"
            title="Copy link đặt lịch"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Link</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddBooking(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-spa-rose to-spa-rose-deep text-white text-xs font-semibold shadow-soft"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Đặt hộ</span>
          </button>
        </div>
      }
    >
      {/* Pending Approval Queue */}
      {pendingBookings.length > 0 && (
        <Card className="border-amber-200 bg-amber-50/50 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-amber-800">
              Đơn đặt online chờ xác nhận ({pendingBookings.length})
            </h2>
          </div>
          <div className="space-y-2">
            {pendingBookings.map((b) => (
              <div
                key={b.id}
                className="p-3 rounded-xl bg-white border border-amber-200 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-spa-plum">{b.customerName}</p>
                    <p className="text-xs text-spa-muted">
                      {formatDateVN(b.date)} lúc{' '}
                      <strong className="text-spa-rose-deep">{b.timeSlot}</strong> •{' '}
                      {b.serviceName}
                    </p>
                    {b.note && (
                      <p className="text-[11px] text-spa-muted italic mt-0.5">
                        "{b.note}"
                      </p>
                    )}
                  </div>
                  <a
                    href={`tel:${b.customerPhone}`}
                    className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200"
                    aria-label="Gọi khách"
                  >
                    <Phone className="w-3.5 h-3.5" />
                  </a>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleStatusChange(b, 'confirmed')}
                    className="flex-1 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center justify-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Duyệt lịch</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStatusChange(b, 'cancelled')}
                    className="px-3 py-1.5 rounded-xl border border-red-200 text-red-600 text-xs font-semibold flex items-center justify-center gap-1"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Từ chối</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Date Picker & Slot Capacity Grid */}
      <Card className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-spa-plum">Sức chứa theo ca</p>
            <p className="text-[11px] text-spa-muted capitalize">
              {formatDateFullVN(selectedDate)}
            </p>
          </div>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-spa-border text-xs font-semibold bg-spa-cream"
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          {daySlots.map((slot) => (
            <button
              key={slot.timeSlot}
              type="button"
              onClick={() => setEditingSlot(slot)}
              className={`p-2.5 rounded-xl border text-left transition-colors ${
                slot.status === 'CLOSED'
                  ? 'bg-stone-100 border-stone-300 text-stone-500'
                  : slot.status === 'FULL'
                    ? 'bg-red-50 border-red-200 text-red-700'
                    : 'bg-emerald-50/70 border-emerald-200 text-emerald-800'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold">{slot.timeSlot}</span>
                {slot.isClosed ? (
                  <Lock className="w-3 h-3" />
                ) : (
                  <SlidersHorizontal className="w-3 h-3 opacity-60" />
                )}
              </div>
              <p className="text-[11px] font-medium mt-1">
                {slot.isClosed
                  ? 'Tạm đóng'
                  : `${slot.bookedCount}/${slot.maxCapacity} khách`}
              </p>
              {slot.pendingCount > 0 && (
                <p className="text-[10px] text-amber-700 font-semibold">
                  +{slot.pendingCount} chờ
                </p>
              )}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-spa-muted">
          Bấm vào từng khung giờ để tăng/giảm số KTV hoặc khóa/mở ca.
        </p>
      </Card>

      {/* Bookings List for Selected Date */}
      <div className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-spa-muted px-1">
          Danh sách lịch hẹn ngày {formatDateVN(selectedDate)} ({dayBookings.length})
        </h2>

        {dayBookings.length === 0 ? (
          <EmptyState
            icon={<CalendarClock className="w-6 h-6" />}
            title="Chưa có lịch hẹn nào"
            description="Bấm 'Đặt hộ' ở góc trên hoặc gửi link đặt lịch cho khách."
          />
        ) : (
          dayBookings.map((b) => (
            <Card key={b.id} className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-lg bg-spa-rose-soft text-spa-rose-deep text-xs font-bold">
                      {b.timeSlot}
                    </span>
                    <h3 className="text-sm font-bold text-spa-plum">
                      {b.customerName}
                    </h3>
                  </div>
                  <p className="text-xs text-spa-muted mt-1">{b.serviceName}</p>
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

              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-spa-border/70">
                <a
                  href={`tel:${b.customerPhone}`}
                  className="px-2.5 py-1 rounded-lg bg-spa-cream border border-spa-border text-[11px] font-medium text-spa-plum"
                >
                  {b.customerPhone}
                </a>

                {b.status === 'pending' && (
                  <button
                    type="button"
                    onClick={() => handleStatusChange(b, 'confirmed')}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold"
                  >
                    Xác nhận
                  </button>
                )}

                {b.status === 'confirmed' && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleStatusChange(b, 'completed')}
                      className="px-2.5 py-1 rounded-lg bg-spa-rose text-white text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Hoàn thành</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStatusChange(b, 'no_show')}
                      className="px-2.5 py-1 rounded-lg border border-stone-300 text-stone-600 text-[11px] font-medium"
                    >
                      Không đến
                    </button>
                  </>
                )}

                {(b.status === 'pending' || b.status === 'confirmed') && (
                  <button
                    type="button"
                    onClick={() => handleStatusChange(b, 'cancelled')}
                    className="px-2.5 py-1 rounded-lg border border-red-200 text-red-600 text-[11px] font-medium"
                  >
                    Hủy lịch
                  </button>
                )}

                {b.status === 'cancelled' && (
                  <button
                    type="button"
                    onClick={() => handleStatusChange(b, 'confirmed')}
                    className="px-2.5 py-1 rounded-lg border border-emerald-200 text-emerald-700 text-[11px] font-medium inline-flex items-center gap-1"
                  >
                    <Unlock className="w-3 h-3" />
                    <span>Khôi phục</span>
                  </button>
                )}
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
          showToast('Đã cập nhật sức chứa ca');
        }}
      />

      <AdminBookingModal
        open={showAddBooking}
        onClose={() => setShowAddBooking(false)}
        defaultDate={selectedDate}
        settings={settings}
        customers={customers}
        services={services}
        onSave={async (booking) => {
          await saveBooking(booking);
          showToast('Đã tạo lịch hẹn cho khách');
        }}
      />

      <CheckinModal
        open={Boolean(checkinPkg)}
        onClose={() => setCheckinPkg(null)}
        pkg={checkinPkg}
        onConfirm={async (input) => {
          await checkinSession(input);
          showToast('Đã check-in trừ 1 buổi vào gói của khách');
        }}
      />
    </MobileShell>
  );
}
