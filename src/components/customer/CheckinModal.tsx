import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, Trash2 } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { FormErrorBanner } from '../ui/FormErrorBanner';
import { useToast } from '../ui/Toast';
import type { CustomerPackage, Technician } from '../../types/models';
import { PHOTO_TAG_LABELS, addDaysISO, todayISO } from '../../utils/format';
import { getFriendlyErrorMessage } from '../../utils/errors';
import { compressImageFile } from '../../utils/image';

interface SessionPhotoDraft {
  dataUrl: string;
  tag: 'before' | 'after' | 'progress';
}

interface CheckinModalProps {
  open: boolean;
  onClose: () => void;
  pkg: CustomerPackage | null;
  technicians?: Technician[];
  onConfirm: (input: {
    pkg: CustomerPackage;
    date: string;
    technicianName?: string;
    skinStatusNote: string;
    nextSuggestedDate?: string;
    photos?: { dataUrl: string; tag?: 'before' | 'after' | 'progress' }[];
  }) => Promise<void>;
}

export function CheckinModal({
  open,
  onClose,
  pkg,
  technicians = [],
  onConfirm,
}: CheckinModalProps) {
  const { showToast } = useToast();
  const [date, setDate] = useState(todayISO());
  const [formError, setFormError] = useState('');
  const [technicianName, setTechnicianName] = useState('');
  const [skinStatusNote, setSkinStatusNote] = useState('');
  const [nextSuggestedDate, setNextSuggestedDate] = useState('');
  const [photos, setPhotos] = useState<SessionPhotoDraft[]>([]);
  const [photoTag, setPhotoTag] = useState<'before' | 'after' | 'progress'>('progress');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const activeTechs = technicians.filter((t) => t.active);

  useEffect(() => {
    if (!open || !pkg) return;
    const today = todayISO();
    setDate(today);
    setFormError('');
    setTechnicianName(activeTechs[0]?.name || '');
    setSkinStatusNote('');
    setPhotos([]);
    const nextNum = pkg.usedSessions + 1;
    setPhotoTag(nextNum === 1 ? 'before' : nextNum >= pkg.totalSessions ? 'after' : 'progress');
    const willFinish = nextNum >= pkg.totalSessions;
    setNextSuggestedDate(willFinish ? '' : addDaysISO(today, pkg.cycleDays));
  }, [open, pkg]);

  if (!pkg) return null;

  const handleDateChange = (newDate: string) => {
    setDate(newDate);
    if (pkg.usedSessions + 1 < pkg.totalSessions && newDate) {
      setNextSuggestedDate(addDaysISO(newDate, pkg.cycleDays));
    }
  };

  const handleAddPhotos = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploading(true);
    try {
      const added: SessionPhotoDraft[] = [];
      for (const file of files) {
        const dataUrl = await compressImageFile(file);
        added.push({ dataUrl, tag: photoTag });
      }
      setPhotos((prev) => [...prev, ...added]);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleSubmit = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    setFormError('');
    if (!date) {
      const msg = 'Vui lòng chọn ngày thực hiện buổi liệu trình.';
      setFormError(msg);
      showToast(msg, 'error');
      return;
    }
    setSaving(true);
    try {
      await onConfirm({
        pkg,
        date,
        technicianName,
        skinStatusNote: skinStatusNote || 'Hoàn thành buổi liệu trình bình thường.',
        nextSuggestedDate: nextSuggestedDate || undefined,
        photos: photos.length > 0 ? photos : undefined,
      });
      onClose();
    } catch (err) {
      const msg = getFriendlyErrorMessage(err);
      setFormError(msg);
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Check-in buổi ${pkg.usedSessions + 1}/${pkg.totalSessions}`}
      footer={
        <div className="space-y-2">
          <FormErrorBanner message={formError} />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl border border-spa-border text-sm font-medium text-spa-muted"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={() => handleSubmit()}
              disabled={saving}
              className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-spa-rose to-spa-rose-deep text-white text-sm font-semibold shadow-soft disabled:opacity-60"
            >
              {saving ? 'Đang lưu...' : 'Xác nhận trừ 1 buổi'}
            </button>
          </div>
        </div>
      }
    >
      <form noValidate onSubmit={handleSubmit} className="space-y-3.5">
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
            {activeTechs.length > 0 ? (
              <select
                value={technicianName}
                onChange={(e) => setTechnicianName(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-spa-border text-sm bg-white"
              >
                <option value="">-- Chọn KTV --</option>
                {activeTechs.map((t) => (
                  <option key={t.id} value={t.name}>
                    {t.name}
                  </option>
                ))}
              </select>
            ) : (
              <input
                value={technicianName}
                onChange={(e) => setTechnicianName(e.target.value)}
                placeholder="VD: KTV Lan"
                className="w-full px-3 py-2.5 rounded-xl border border-spa-border text-sm"
              />
            )}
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

        {/* Optional session photos */}
        <div className="p-3 rounded-xl bg-spa-cream border border-spa-border space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-spa-plum">
              Ảnh da buổi này ({photos.length})
            </span>
            <div className="flex items-center gap-1.5">
              <select
                value={photoTag}
                onChange={(e) =>
                  setPhotoTag(e.target.value as 'before' | 'after' | 'progress')
                }
                className="px-2 py-1 rounded-lg border border-spa-border bg-white text-[11px]"
              >
                {Object.entries(PHOTO_TAG_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-spa-rose-soft text-spa-rose-deep text-xs font-semibold"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{uploading ? 'Đang xử lý...' : 'Chụp / Tải'}</span>
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleAddPhotos}
                className="hidden"
              />
            </div>
          </div>
          {photos.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {photos.map((p, idx) => (
                <div
                  key={idx}
                  className="relative aspect-square rounded-lg overflow-hidden border border-spa-border bg-white"
                >
                  <img src={p.dataUrl} alt="Ảnh buổi làm" className="w-full h-full object-cover" />
                  <span className="absolute bottom-1 left-1 px-1 py-0.5 rounded bg-black/60 text-[9px] text-white">
                    {PHOTO_TAG_LABELS[p.tag]}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                    className="absolute top-1 right-1 p-1 rounded-full bg-black/60 text-white"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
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
      </form>
    </Modal>
  );
}
