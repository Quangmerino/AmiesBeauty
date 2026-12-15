import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { AlertTriangle, Camera, Trash2 } from 'lucide-react';
import { Modal, ModalActions } from '../ui/Modal';
import { FormErrorBanner } from '../ui/FormErrorBanner';
import { DatePickerField } from '../ui/DateTimePicker';
import { Button, Field, IconButton, Input, Segmented, Select, Textarea } from '../ui/form';
import { useToast } from '../ui/Toast';
import type { CustomerPackage, Technician } from '../../types/models';
import { PHOTO_TAG_LABELS, addDaysISO, formatDateVN, todayISO } from '../../utils/format';
import { getFriendlyErrorMessage } from '../../utils/errors';
import { compressImageFile } from '../../utils/image';

type PhotoTag = 'before' | 'after' | 'progress';

interface SessionPhotoDraft {
  id: string;
  dataUrl: string;
  tag: PhotoTag;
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
    photos?: { dataUrl: string; tag?: PhotoTag }[];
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
  const uid = useId();
  const [date, setDate] = useState(todayISO());
  const [formError, setFormError] = useState('');
  const [technicianName, setTechnicianName] = useState('');
  const [skinStatusNote, setSkinStatusNote] = useState('');
  const [nextSuggestedDate, setNextSuggestedDate] = useState('');
  const [photos, setPhotos] = useState<SessionPhotoDraft[]>([]);
  const [photoTag, setPhotoTag] = useState<PhotoTag>('progress');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const wasOpenRef = useRef(false);

  const activeTechs = technicians.filter((t) => t.active);

  // H3: chỉ reset khi modal vừa mở (không reset khi danh sách KTV / pkg đổi identity)
  useEffect(() => {
    const isOpen = open && Boolean(pkg);
    if (isOpen && !wasOpenRef.current && pkg) {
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
    }
    wasOpenRef.current = isOpen;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pkg]);

  if (!pkg) return null;

  const willFinish = pkg.usedSessions + 1 >= pkg.totalSessions;
  const isExpired = Boolean(pkg.expiresAt && pkg.expiresAt < todayISO());
  const isDirty = open && (skinStatusNote.trim().length > 0 || photos.length > 0);

  const handleDateChange = (newDate: string) => {
    setDate(newDate);
    if (!willFinish && newDate) {
      setNextSuggestedDate(addDaysISO(newDate, pkg.cycleDays));
    }
  };

  const handleAddPhotos = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploading(true);
    let failed = 0;
    let lastError: unknown = null;
    try {
      const added: SessionPhotoDraft[] = [];
      for (const file of files) {
        try {
          const dataUrl = await compressImageFile(file);
          added.push({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            dataUrl,
            tag: photoTag,
          });
        } catch (err) {
          failed += 1;
          lastError = err;
        }
      }
      if (added.length > 0) setPhotos((prev) => [...prev, ...added]);
      if (failed > 0) {
        showToast(
          failed === files.length
            ? getFriendlyErrorMessage(lastError)
            : `Không xử lý được ${failed} ảnh: ${getFriendlyErrorMessage(lastError)}`,
          'error'
        );
      }
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const fail = (msg: string) => {
    setFormError(msg);
    showToast(msg, 'error');
  };

  const handleSubmit = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (saving || uploading) return;
    setFormError('');
    if (!date) return fail('Vui lòng chọn ngày thực hiện buổi liệu trình.');
    if (date > todayISO()) return fail('Ngày thực hiện không được ở tương lai.');
    if (!willFinish && nextSuggestedDate && nextSuggestedDate < date) {
      return fail('Ngày hẹn tiếp theo phải sau ngày thực hiện.');
    }
    setSaving(true);
    try {
      await onConfirm({
        pkg,
        date,
        technicianName: technicianName.trim() || undefined,
        skinStatusNote: skinStatusNote.trim() || 'Hoàn thành buổi liệu trình bình thường.',
        nextSuggestedDate: willFinish ? undefined : nextSuggestedDate || undefined,
        photos:
          photos.length > 0 ? photos.map((p) => ({ dataUrl: p.dataUrl, tag: p.tag })) : undefined,
      });
      onClose();
    } catch (err) {
      fail(getFriendlyErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const fid = (name: string) => `${uid}-${name}`;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Check-in buổi ${pkg.usedSessions + 1}/${pkg.totalSessions}`}
      busy={saving}
      confirmCloseMessage={isDirty ? 'Bạn có ghi chú/ảnh chưa lưu. Đóng và bỏ các thay đổi này?' : undefined}
      footer={
        <div className="space-y-2">
          <FormErrorBanner message={formError} />
          <ModalActions>
            <Button variant="outline" onClick={onClose} disabled={saving}>
              Hủy
            </Button>
            <Button onClick={() => handleSubmit()} loading={saving} disabled={uploading}>
              {saving ? 'Đang lưu...' : uploading ? 'Đang xử lý ảnh...' : 'Xác nhận trừ 1 buổi'}
            </Button>
          </ModalActions>
        </div>
      }
    >
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <div className="p-3 rounded-xl bg-spa-rose-soft/70 border border-spa-border min-w-0">
          <p className="text-xs text-spa-muted">Gói dịch vụ</p>
          <p className="text-sm font-semibold text-spa-plum break-words">{pkg.serviceName}</p>
          {willFinish && (
            <p className="text-xs text-emerald-700 font-medium mt-1">
              Đây là buổi cuối — gói sẽ được đánh dấu hoàn thành.
            </p>
          )}
        </div>

        {isExpired && (
          <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2 text-xs text-amber-800">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
            <span>Gói đã hết hạn sử dụng từ {formatDateVN(pkg.expiresAt)}.</span>
          </div>
        )}

        <DatePickerField
          label="Ngày thực hiện"
          required
          mode="past"
          max={todayISO()}
          value={date}
          onChange={handleDateChange}
        />

        <Field label="KTV thực hiện" htmlFor={fid('tech')}>
          {activeTechs.length > 0 ? (
            <Select
              id={fid('tech')}
              value={technicianName}
              onChange={(e) => setTechnicianName(e.target.value)}
            >
              <option value="">-- Chọn KTV --</option>
              {activeTechs.map((t) => (
                <option key={t.id} value={t.name}>
                  {t.name}
                </option>
              ))}
            </Select>
          ) : (
            <Input
              id={fid('tech')}
              value={technicianName}
              onChange={(e) => setTechnicianName(e.target.value)}
              placeholder="VD: KTV Lan"
            />
          )}
        </Field>

        <Field label="Tình trạng da / Ghi chú buổi làm" htmlFor={fid('note')}>
          <Textarea
            id={fid('note')}
            rows={2}
            value={skinStatusNote}
            onChange={(e) => setSkinStatusNote(e.target.value)}
            placeholder="VD: Da đáp ứng tốt, giảm thâm, tăng mức năng lượng nhẹ..."
          />
        </Field>

        {/* Optional session photos */}
        <div className="p-3 rounded-xl bg-spa-cream border border-spa-border space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-semibold text-spa-plum">
              Ảnh buổi này ({photos.length})
            </span>
            <Button
              size="sm"
              variant="soft"
              onClick={() => fileRef.current?.click()}
              loading={uploading}
              leftIcon={<Camera className="w-4 h-4" />}
            >
              {uploading ? 'Đang xử lý...' : 'Chụp / Tải ảnh'}
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleAddPhotos}
              className="hidden"
            />
          </div>
          <Segmented
            ariaLabel="Nhãn cho ảnh sắp tải"
            value={photoTag}
            onChange={setPhotoTag}
            options={(['before', 'progress', 'after'] as const).map((k) => ({
              value: k,
              label: PHOTO_TAG_LABELS[k],
            }))}
          />
          {photos.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {photos.map((p) => (
                <div
                  key={p.id}
                  className="relative aspect-square rounded-lg overflow-hidden border border-spa-border bg-white"
                >
                  <img src={p.dataUrl} alt="Ảnh buổi làm" className="w-full h-full object-cover" />
                  <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/65 text-xs text-white">
                    {PHOTO_TAG_LABELS[p.tag]}
                  </span>
                  <IconButton
                    label="Bỏ ảnh này"
                    variant="danger"
                    onClick={() => setPhotos((prev) => prev.filter((x) => x.id !== p.id))}
                    className="absolute top-1 right-1 shadow-sm"
                  >
                    <Trash2 className="w-4 h-4" />
                  </IconButton>
                </div>
              ))}
            </div>
          )}
        </div>

        {!willFinish && (
          <DatePickerField
            label={`Ngày hẹn buổi tiếp theo (+${pkg.cycleDays} ngày)`}
            mode="future"
            min={date || undefined}
            value={nextSuggestedDate}
            onChange={setNextSuggestedDate}
          />
        )}
      </form>
    </Modal>
  );
}
