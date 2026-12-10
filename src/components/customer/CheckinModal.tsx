import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '../ui/Modal';
import type { CustomerPackage } from '../../types/models';
import { addDaysISO, todayISO } from '../../utils/format';

interface CheckinModalProps {
  open: boolean;
  onClose: () => void;
  pkg: CustomerPackage | null;
  onConfirm: (input: {
    pkg: CustomerPackage;
    date: string;
    technicianName?: string;
    skinStatusNote: string;
    nextSuggestedDate?: string;
  }) => Promise<void>;
}

export function CheckinModal({ open, onClose, pkg, onConfirm }: CheckinModalProps) {
  const [date, setDate] = useState(todayISO());
  const [technicianName, setTechnicianName] = useState('');
  const [skinStatusNote, setSkinStatusNote] = useState('');
  const [nextSuggestedDate, setNextSuggestedDate] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !pkg) return;
    const today = todayISO();
    setDate(today);
    setTechnicianName('');
    setSkinStatusNote('');
    const willFinish = pkg.usedSessions + 1 >= pkg.totalSessions;
    setNextSuggestedDate(willFinish ? '' : addDaysISO(today, pkg.cycleDays));
  }, [open, pkg]);

  if (!pkg) return null;

  const handleDateChange = (newDate: string) => {
    setDate(newDate);
    if (pkg.usedSessions + 1 < pkg.totalSessions && newDate) {
      setNextSuggestedDate(addDaysISO(newDate, pkg.cycleDays));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onConfirm({
        pkg,
        date,
        technicianName,
        skinStatusNote: skinStatusNote || 'Hoàn thành buổi liệu trình bình thường.',
        nextSuggestedDate: nextSuggestedDate || undefined,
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
      title={`Check-in buổi ${pkg.usedSessions + 1}/${pkg.totalSessions}`}
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="p-3 rounded-xl bg-spa-rose-soft/70 border border-spa-border">
          <p className="text-xs text-spa-muted">Gói dịch vụ</p>
          <p className="text-sm font-semibold text-spa-plum">{pkg.serviceName}</p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Ngày thực hiện
            </label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => handleDateChange(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-spa-border text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              KTV thực hiện
            </label>
            <input
              value={technicianName}
              onChange={(e) => setTechnicianName(e.target.value)}
              placeholder="VD: KTV Lan"
              className="w-full px-3 py-2.5 rounded-xl border border-spa-border text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-spa-plum mb-1">
            Tình trạng da / Ghi chú buổi làm
          </label>
          <textarea
            rows={2}
            value={skinStatusNote}
            onChange={(e) => setSkinStatusNote(e.target.value)}
            placeholder="VD: Da đáp ứng tốt, giảm thâm, tăng mức năng lượng nhẹ..."
            className="w-full px-3.5 py-2 rounded-xl border border-spa-border text-sm"
          />
        </div>

        {pkg.usedSessions + 1 < pkg.totalSessions && (
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Ngày hẹn chu kỳ tiếp theo (+{pkg.cycleDays} ngày)
            </label>
            <input
              type="date"
              value={nextSuggestedDate}
              onChange={(e) => setNextSuggestedDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border text-sm"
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
            className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-spa-rose to-spa-rose-deep text-white text-sm font-semibold shadow-soft disabled:opacity-60"
          >
            {saving ? 'Đang lưu...' : 'Xác nhận trừ 1 buổi'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
