import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '../ui/Modal';
import type { SlotAvailability } from '../../services/slotService';
import type { SlotOverride } from '../../types/models';
import { formatDateVN } from '../../utils/format';

interface SlotCapacityModalProps {
  open: boolean;
  onClose: () => void;
  slot: SlotAvailability | null;
  onSave: (override: SlotOverride) => Promise<void>;
}

export function SlotCapacityModal({
  open,
  onClose,
  slot,
  onSave,
}: SlotCapacityModalProps) {
  const [maxCapacity, setMaxCapacity] = useState(2);
  const [isClosed, setIsClosed] = useState(false);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !slot) return;
    setMaxCapacity(slot.maxCapacity);
    setIsClosed(slot.isClosed);
    setReason(slot.reason || '');
  }, [open, slot]);

  if (!slot) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        id: `${slot.date}_${slot.timeSlot}`,
        date: slot.date,
        timeSlot: slot.timeSlot,
        maxCapacity: Math.max(1, maxCapacity),
        isClosed,
        reason: reason.trim() || undefined,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Cấu hình ca ${slot.timeSlot} (${formatDateVN(slot.date)})`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="p-3 rounded-xl bg-spa-cream border border-spa-border text-xs flex justify-between">
          <span className="text-spa-muted">Đã đặt trong ca này:</span>
          <span className="font-bold text-spa-plum">{slot.bookedCount} khách</span>
        </div>

        <div>
          <label className="block text-xs font-semibold text-spa-plum mb-1.5">
            Số khách tối đa (theo số KTV trực ca)
          </label>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMaxCapacity((v) => Math.max(1, v - 1))}
              className="w-10 h-10 rounded-xl border border-spa-border bg-white text-lg font-bold text-spa-plum"
            >
              -
            </button>
            <input
              type="number"
              min={1}
              max={20}
              value={maxCapacity}
              onChange={(e) => setMaxCapacity(Math.max(1, Number(e.target.value)))}
              className="w-20 text-center py-2 rounded-xl border border-spa-border text-base font-bold"
            />
            <button
              type="button"
              onClick={() => setMaxCapacity((v) => Math.min(20, v + 1))}
              className="w-10 h-10 rounded-xl border border-spa-border bg-white text-lg font-bold text-spa-plum"
            >
              +
            </button>
          </div>
        </div>

        <label className="flex items-center justify-between p-3 rounded-xl border border-spa-border bg-white cursor-pointer">
          <div>
            <p className="text-sm font-semibold text-spa-plum">Tạm đóng ca này</p>
            <p className="text-xs text-spa-muted">
              Khách hàng sẽ thấy "Tạm đóng" và không thể đặt giờ này
            </p>
          </div>
          <input
            type="checkbox"
            checked={isClosed}
            onChange={(e) => setIsClosed(e.target.checked)}
            className="w-5 h-5 accent-spa-rose"
          />
        </label>

        {isClosed && (
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Lý do đóng ca (tùy chọn)
            </label>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="VD: KTV bận đào tạo, bảo trì máy..."
              className="w-full px-3.5 py-2 rounded-xl border border-spa-border text-sm"
            />
          </div>
        )}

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
            {saving ? 'Đang lưu...' : 'Lưu cấu hình ca'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
