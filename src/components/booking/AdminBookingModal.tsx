import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '../ui/Modal';
import type {
  AppSettings,
  Booking,
  Customer,
  ServiceTemplate,
} from '../../types/models';
import { generateId, todayISO } from '../../utils/format';

interface AdminBookingModalProps {
  open: boolean;
  onClose: () => void;
  defaultDate?: string;
  settings: AppSettings;
  customers: Customer[];
  services: ServiceTemplate[];
  onSave: (booking: Booking) => Promise<void>;
}

export function AdminBookingModal({
  open,
  onClose,
  defaultDate,
  settings,
  customers,
  services,
  onSave,
}: AdminBookingModalProps) {
  const [date, setDate] = useState(defaultDate || todayISO());
  const [timeSlot, setTimeSlot] = useState(settings.defaultTimeSlots[0] || '09:00');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [serviceName, setServiceName] = useState(services[0]?.name || '');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDate(defaultDate || todayISO());
    setTimeSlot(settings.defaultTimeSlots[0] || '09:00');
    setSelectedCustomerId('');
    setCustomerName('');
    setCustomerPhone('');
    setServiceName(services[0]?.name || '');
    setNote('');
  }, [open, defaultDate, settings.defaultTimeSlots, services]);

  const handlePickCustomer = (id: string) => {
    setSelectedCustomerId(id);
    const c = customers.find((item) => item.id === id);
    if (c) {
      setCustomerName(c.fullName);
      setCustomerPhone(c.phone);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !customerPhone.trim()) return;
    setSaving(true);
    try {
      const now = new Date().toISOString();
      await onSave({
        id: generateId('bk'),
        date,
        timeSlot,
        customerId: selectedCustomerId || undefined,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        serviceName: serviceName.trim() || 'Chăm sóc da',
        note: note.trim() || undefined,
        status: 'confirmed',
        source: 'admin_manual',
        createdAt: now,
        updatedAt: now,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Đặt lịch hộ khách">
      <form onSubmit={handleSubmit} className="space-y-3.5">
        {customers.length > 0 && (
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Chọn khách có sẵn (tùy chọn)
            </label>
            <select
              value={selectedCustomerId}
              onChange={(e) => handlePickCustomer(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border text-sm bg-white"
            >
              <option value="">-- Khách mới / Nhập tay --</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName} - {c.phone}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Tên khách hàng <span className="text-red-500">*</span>
            </label>
            <input
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Họ và tên"
              className="w-full px-3 py-2.5 rounded-xl border border-spa-border text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Số điện thoại <span className="text-red-500">*</span>
            </label>
            <input
              required
              type="tel"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="090xxxxxxx"
              className="w-full px-3 py-2.5 rounded-xl border border-spa-border text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Ngày hẹn
            </label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-spa-border text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Khung giờ
            </label>
            <select
              value={timeSlot}
              onChange={(e) => setTimeSlot(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-spa-border text-sm bg-white"
            >
              {settings.defaultTimeSlots.map((slot) => (
                <option key={slot} value={slot}>
                  {slot}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-spa-plum mb-1">
            Dịch vụ
          </label>
          <input
            list="amies-services-list"
            value={serviceName}
            onChange={(e) => setServiceName(e.target.value)}
            placeholder="Chọn hoặc nhập tên dịch vụ"
            className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border text-sm"
          />
          <datalist id="amies-services-list">
            {services.map((s) => (
              <option key={s.id} value={s.name} />
            ))}
          </datalist>
        </div>

        <div>
          <label className="block text-xs font-semibold text-spa-plum mb-1">
            Ghi chú
          </label>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Yêu cầu KTV, lưu ý..."
            className="w-full px-3.5 py-2 rounded-xl border border-spa-border text-sm"
          />
        </div>

        <div className="flex gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-spa-border text-sm font-medium text-spa-muted"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-spa-rose to-spa-rose-deep text-white text-sm font-semibold shadow-soft"
          >
            {saving ? 'Đang lưu...' : 'Tạo & Xác nhận lịch'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
