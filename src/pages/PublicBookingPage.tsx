import { useMemo, useState, type FormEvent } from 'react';
import {
  Sparkles,
  Calendar,
  Clock,
  CheckCircle2,
  MessageCircle,
  MapPin,
  ArrowLeft,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useApp } from '../store/AppContext';
import { computeDaySlots } from '../services/slotService';
import { Card } from '../components/ui/Card';
import {
  formatDateFullVN,
  formatDateVN,
  generateId,
  normalizePhone,
  todayISO,
} from '../utils/format';

export function PublicBookingPage() {
  const { ready, settings, services, bookings, slotOverrides, saveBooking } = useApp();

  const [date, setDate] = useState(todayISO());
  const [selectedSlot, setSelectedSlot] = useState<string>('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [serviceName, setServiceName] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedInfo, setSubmittedInfo] = useState<{
    date: string;
    timeSlot: string;
    serviceName: string;
    customerName: string;
  } | null>(null);

  const daySlots = useMemo(() => {
    const dayBookings = bookings.filter((b) => b.date === date);
    const dayOverrides = slotOverrides.filter((o) => o.date === date);
    return computeDaySlots(date, settings, dayBookings, dayOverrides);
  }, [date, settings, bookings, slotOverrides]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedSlot || !customerName.trim() || !customerPhone.trim()) return;

    const chosen = daySlots.find((s) => s.timeSlot === selectedSlot);
    if (!chosen || chosen.status !== 'AVAILABLE') return;

    setSubmitting(true);
    try {
      const chosenService = serviceName.trim() || services[0]?.name || 'Tư vấn & Chăm sóc da';
      const now = new Date().toISOString();
      await saveBooking({
        id: generateId('bk'),
        date,
        timeSlot: selectedSlot,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        serviceName: chosenService,
        note: note.trim() || undefined,
        status: 'pending',
        source: 'customer_online',
        createdAt: now,
        updatedAt: now,
      });
      setSubmittedInfo({
        date,
        timeSlot: selectedSlot,
        serviceName: chosenService,
        customerName: customerName.trim(),
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (!ready) {
    return (
      <div className="min-h-screen bg-spa-cream flex items-center justify-center p-6">
        <p className="text-sm text-spa-muted">Đang tải lịch trống...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-spa-cream flex flex-col items-center pb-10">
      <header className="w-full bg-gradient-to-br from-spa-rose to-spa-rose-deep text-white px-4 pt-6 pb-8 rounded-b-[2rem] shadow-card">
        <div className="max-w-lg mx-auto space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-2xl bg-white/20 flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold">{settings.spaName}</h1>
                <p className="text-xs text-white/85">Đặt lịch hẹn trực tuyến</p>
              </div>
            </div>
            <Link
              to="/"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/15 text-xs font-medium hover:bg-white/25"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Quản trị</span>
            </Link>
          </div>
          {settings.spaAddress && (
            <p className="text-xs text-white/90 flex items-center gap-1.5 pt-1">
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span>{settings.spaAddress}</span>
            </p>
          )}
        </div>
      </header>

      <main className="w-full max-w-lg px-4 -mt-4 space-y-4">
        {submittedInfo ? (
          <Card className="p-6 text-center space-y-4">
            <div className="w-14 h-14 mx-auto rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-spa-plum">
                Gửi yêu cầu đặt lịch thành công!
              </h2>
              <p className="text-xs text-spa-muted">
                Cảm ơn chị <strong>{submittedInfo.customerName}</strong>.{' '}
                {settings.spaName} sẽ xác nhận lịch hẹn của chị trong ít phút.
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-spa-cream border border-spa-border text-left text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-spa-muted">Ngày hẹn:</span>
                <span className="font-bold text-spa-plum">
                  {formatDateVN(submittedInfo.date)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-spa-muted">Khung giờ:</span>
                <span className="font-bold text-spa-rose-deep">
                  {submittedInfo.timeSlot}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-spa-muted">Dịch vụ:</span>
                <span className="font-semibold text-spa-plum">
                  {submittedInfo.serviceName}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-2">
              <a
                href={`https://zalo.me/${normalizePhone(settings.spaZaloPhone)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3 rounded-2xl bg-sky-500 text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-soft"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Liên hệ Zalo Spa (nếu cần đổi giờ gấp)</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  setSubmittedInfo(null);
                  setSelectedSlot('');
                  setNote('');
                }}
                className="w-full py-2.5 rounded-2xl border border-spa-border text-xs font-semibold text-spa-muted"
              >
                Đặt thêm lịch khác
              </button>
            </div>
          </Card>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Step 1: Date */}
            <Card className="space-y-3">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-spa-rose" />
                <h2 className="text-sm font-bold text-spa-plum">1. Chọn ngày hẹn</h2>
              </div>
              <input
                type="date"
                min={todayISO()}
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setSelectedSlot('');
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border text-sm font-medium bg-spa-cream/60"
              />
              <p className="text-xs text-spa-muted capitalize">{formatDateFullVN(date)}</p>
            </Card>

            {/* Step 2: Slot Grid */}
            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-spa-rose" />
                  <h2 className="text-sm font-bold text-spa-plum">2. Chọn khung giờ</h2>
                </div>
                <span className="text-[11px] text-spa-muted">Cập nhật trực tiếp</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {daySlots.map((slot) => {
                  const isSelected = selectedSlot === slot.timeSlot;
                  const disabled = slot.status !== 'AVAILABLE';

                  return (
                    <button
                      key={slot.timeSlot}
                      type="button"
                      disabled={disabled}
                      onClick={() => setSelectedSlot(slot.timeSlot)}
                      className={`p-3 rounded-2xl border text-left transition-all ${
                        disabled
                          ? 'bg-stone-50 border-stone-200 opacity-60 cursor-not-allowed'
                          : isSelected
                            ? 'bg-spa-rose text-white border-spa-rose-deep shadow-soft'
                            : 'bg-white border-spa-border hover:border-spa-rose'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`text-base font-bold ${
                            isSelected ? 'text-white' : 'text-spa-plum'
                          }`}
                        >
                          {slot.timeSlot}
                        </span>
                        <span
                          className={`w-2 h-2 rounded-full ${
                            slot.status === 'AVAILABLE'
                              ? isSelected
                                ? 'bg-white'
                                : 'bg-emerald-500'
                              : slot.status === 'FULL'
                                ? 'bg-red-500'
                                : 'bg-stone-400'
                          }`}
                        />
                      </div>
                      <p
                        className={`text-[11px] mt-1 font-medium ${
                          isSelected
                            ? 'text-white/90'
                            : slot.status === 'AVAILABLE'
                              ? 'text-emerald-700'
                              : slot.status === 'FULL'
                                ? 'text-red-600'
                                : 'text-stone-500'
                        }`}
                      >
                        {slot.status === 'AVAILABLE'
                          ? `Còn ${slot.availableCount}/${slot.maxCapacity} chỗ`
                          : slot.status === 'FULL'
                            ? 'Hết chỗ'
                            : 'Tạm đóng'}
                      </p>
                    </button>
                  );
                })}
              </div>
            </Card>

            {/* Step 3: Customer Info */}
            <Card className="space-y-3">
              <h2 className="text-sm font-bold text-spa-plum">3. Thông tin của chị</h2>

              <div>
                <label className="block text-xs font-semibold text-spa-plum mb-1">
                  Họ và tên <span className="text-red-500">*</span>
                </label>
                <input
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="VD: Nguyễn Minh Anh"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-spa-plum mb-1">
                  Số điện thoại (Zalo) <span className="text-red-500">*</span>
                </label>
                <input
                  required
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="090xxxxxxx"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-spa-plum mb-1">
                  Dịch vụ quan tâm
                </label>
                <select
                  value={serviceName}
                  onChange={(e) => setServiceName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border text-sm bg-white"
                >
                  {services.map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                  <option value="Tư vấn & Chăm sóc da">Tư vấn & Chăm sóc da</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-spa-plum mb-1">
                  Ghi chú thêm (tùy chọn)
                </label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="VD: Em muốn làm buổi chiều hoặc chọn mẫu nail..."
                  className="w-full px-3.5 py-2 rounded-xl border border-spa-border text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={!selectedSlot || submitting}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-spa-rose to-spa-rose-deep text-white font-bold text-sm shadow-soft disabled:opacity-50"
              >
                {submitting
                  ? 'Đang gửi đặt lịch...'
                  : selectedSlot
                    ? `Xác nhận đặt lịch lúc ${selectedSlot}`
                    : 'Vui lòng chọn khung giờ ở trên'}
              </button>
            </Card>
          </form>
        )}
      </main>
    </div>
  );
}
