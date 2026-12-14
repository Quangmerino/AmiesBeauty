import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { AlertTriangle, Camera, Trash2 } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { FormErrorBanner } from '../ui/FormErrorBanner';
import { useToast } from '../ui/Toast';
import type { Customer, CustomerPhoto, CustomerSource } from '../../types/models';
import {
  CUSTOMER_SOURCE_LABELS,
  SKIN_CONDITION_PRESETS,
  generateId,
  normalizePhone,
  todayISO,
} from '../../utils/format';
import { getFriendlyErrorMessage } from '../../utils/errors';
import { compressImageFile } from '../../utils/image';

interface CustomerFormModalProps {
  open: boolean;
  onClose: () => void;
  initial?: Customer;
  initialPhotos?: CustomerPhoto[];
  existingCustomers?: Customer[];
  onSave: (customer: Customer) => Promise<void>;
}

export function CustomerFormModal({
  open,
  onClose,
  initial,
  initialPhotos,
  existingCustomers = [],
  onSave,
}: CustomerFormModalProps) {
  const { showToast } = useToast();
  const [fullName, setFullName] = useState('');
  const [formError, setFormError] = useState('');
  const [phone, setPhone] = useState('');
  const [birthday, setBirthday] = useState('');
  const [source, setSource] = useState<CustomerSource | ''>('');
  const [allergies, setAllergies] = useState('');
  const [skinConditions, setSkinConditions] = useState<string[]>([]);
  const [customTag, setCustomTag] = useState('');
  const [pathologyNotes, setPathologyNotes] = useState('');
  const [treatmentProtocol, setTreatmentProtocol] = useState('');
  const [homecareNotes, setHomecareNotes] = useState('');
  const [deviceSettings, setDeviceSettings] = useState('');
  const [skinPhotos, setSkinPhotos] = useState<CustomerPhoto[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setFullName(initial?.fullName || '');
    setPhone(initial?.phone || '');
    setBirthday(initial?.birthday || '');
    setSource(initial?.source || '');
    setAllergies(initial?.allergies || '');
    setSkinConditions(initial?.skinConditions || []);
    setPathologyNotes(initial?.pathologyNotes || '');
    setTreatmentProtocol(initial?.treatmentProtocol || '');
    setHomecareNotes(initial?.homecareNotes || '');
    setDeviceSettings(initial?.deviceSettings || '');
    setSkinPhotos(initialPhotos ?? initial?.skinPhotos ?? []);
    setCustomTag('');
    setFormError('');
  }, [open, initial, initialPhotos]);

  const duplicateCustomer = useMemo(() => {
    const clean = normalizePhone(phone);
    if (clean.length < 8) return undefined;
    return existingCustomers.find(
      (c) => c.id !== initial?.id && normalizePhone(c.phone) === clean
    );
  }, [phone, existingCustomers, initial?.id]);

  const toggleTag = (tag: string) => {
    setSkinConditions((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const addCustomTag = () => {
    const t = customTag.trim();
    if (!t) return;
    if (!skinConditions.includes(t)) {
      setSkinConditions((prev) => [...prev, t]);
    }
    setCustomTag('');
  };

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadingPhoto(true);
    try {
      const added: CustomerPhoto[] = [];
      for (const file of files) {
        const dataUrl = await compressImageFile(file);
        added.push({
          id: generateId('photo'),
          dataUrl,
          takenAt: todayISO(),
          tag: 'before',
        });
      }
      setSkinPhotos((prev) => [...added, ...prev]);
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    setFormError('');
    if (fullName.trim().length < 2) {
      const msg = 'Vui lòng nhập họ và tên khách hàng (ít nhất 2 ký tự).';
      setFormError(msg);
      showToast(msg, 'error');
      return;
    }
    const cleanPhone = normalizePhone(phone);
    if (cleanPhone.length < 9) {
      const msg = 'Vui lòng nhập số điện thoại hợp lệ (ít nhất 9 chữ số).';
      setFormError(msg);
      showToast(msg, 'error');
      return;
    }
    if (
      duplicateCustomer &&
      !window.confirm(
        `Số điện thoại ${phone} đã thuộc về khách "${duplicateCustomer.fullName}". Bạn vẫn muốn lưu hồ sơ mới?`
      )
    ) {
      return;
    }
    setSaving(true);
    try {
      const now = new Date().toISOString();
      await onSave({
        id: initial?.id || generateId('cust'),
        fullName: fullName.trim(),
        phone: phone.trim(),
        birthday: birthday || undefined,
        source: source || undefined,
        allergies: allergies.trim() || undefined,
        skinConditions,
        pathologyNotes: pathologyNotes.trim(),
        treatmentProtocol: treatmentProtocol.trim(),
        homecareNotes: homecareNotes.trim() || undefined,
        deviceSettings: deviceSettings.trim() || undefined,
        skinPhotos,
        createdAt: initial?.createdAt || now,
        updatedAt: now,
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
      title={initial ? 'Cập nhật hồ sơ khách hàng' : 'Thêm khách hàng mới'}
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
              {saving ? 'Đang lưu...' : 'Lưu hồ sơ'}
            </button>
          </div>
        </div>
      }
    >
      <form id="customer-form" noValidate onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Họ và tên <span className="text-red-500">*</span>
            </label>
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="VD: Nguyễn Minh Anh"
              className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Số điện thoại <span className="text-red-500">*</span>
            </label>
            <input
              required
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="090xxxxxxx"
              className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
            />
          </div>
        </div>

        {duplicateCustomer && (
          <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center gap-2 text-xs text-amber-800">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
            <span>
              SĐT này đã tồn tại trong hồ sơ của <strong>{duplicateCustomer.fullName}</strong>.
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Ngày sinh
            </label>
            <input
              type="date"
              value={birthday}
              onChange={(e) => setBirthday(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Nguồn khách
            </label>
            <select
              value={source}
              onChange={(e) => setSource(e.target.value as CustomerSource | '')}
              className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
            >
              <option value="">-- Chọn nguồn --</option>
              {Object.entries(CUSTOMER_SOURCE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-red-700 mb-1">
            Lưu ý dị ứng / Chống chỉ định
          </label>
          <input
            value={allergies}
            onChange={(e) => setAllergies(e.target.value)}
            placeholder="VD: Dị ứng BHA, hương liệu..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-red-200 bg-red-50/40 text-sm focus:outline-none focus:ring-2 focus:ring-red-300"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-spa-plum mb-1.5">
            Bệnh lý / Tình trạng da
          </label>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {SKIN_CONDITION_PRESETS.map((tag) => {
              const active = skinConditions.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleTag(tag)}
                  className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                    active
                      ? 'bg-spa-rose text-white border-spa-rose-deep'
                      : 'bg-spa-cream text-spa-muted border-spa-border hover:border-spa-rose/50'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
          <div className="flex gap-2">
            <input
              value={customTag}
              onChange={(e) => setCustomTag(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addCustomTag();
                }
              }}
              placeholder="Thêm tag khác..."
              className="flex-1 px-3 py-2 rounded-xl border border-spa-border text-xs focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
            />
            <button
              type="button"
              onClick={addCustomTag}
              className="px-3 py-2 rounded-xl bg-spa-rose-soft text-spa-rose-deep text-xs font-semibold"
            >
              Thêm
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-spa-plum mb-1">
            Mô tả bệnh lý chi tiết
          </label>
          <textarea
            rows={2}
            value={pathologyNotes}
            onChange={(e) => setPathologyNotes(e.target.value)}
            placeholder="Tình trạng da, vùng mụn/nám, độ nhạy cảm..."
            className="w-full px-3.5 py-2 rounded-xl border border-spa-border text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-spa-plum mb-1">
            Phương pháp & Phác đồ điều trị
          </label>
          <textarea
            rows={2}
            value={treatmentProtocol}
            onChange={(e) => setTreatmentProtocol(e.target.value)}
            placeholder="Phác đồ buổi điều trị, liệu trình đề xuất..."
            className="w-full px-3.5 py-2 rounded-xl border border-spa-border text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-spa-plum mb-1">
            Sản phẩm chăm sóc tại nhà
          </label>
          <input
            value={homecareNotes}
            onChange={(e) => setHomecareNotes(e.target.value)}
            placeholder="VD: SRM Cetaphil, Serum B5, KCN..."
            className="w-full px-3.5 py-2 rounded-xl border border-spa-border text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-spa-plum mb-1">
            Thông số máy / Liều lượng (Filler, Botox)
          </label>
          <input
            value={deviceSettings}
            onChange={(e) => setDeviceSettings(e.target.value)}
            placeholder="VD: Diode Laser 14J, Juvederm 1cc môi, Botox 40U..."
            className="w-full px-3.5 py-2 rounded-xl border border-spa-border text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-semibold text-spa-plum">
              Hình ảnh tình trạng da ({skinPhotos.length})
            </label>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingPhoto}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-spa-rose-soft text-spa-rose-deep text-xs font-semibold"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>{uploadingPhoto ? 'Đang xử lý...' : '+ Tải ảnh'}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handlePhotoUpload}
              className="hidden"
            />
          </div>
          {skinPhotos.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {skinPhotos.map((photo) => (
                <div
                  key={photo.id}
                  className="relative rounded-xl overflow-hidden border border-spa-border bg-spa-cream aspect-square"
                >
                  <img
                    src={photo.dataUrl}
                    alt={photo.caption || 'Ảnh da khách hàng'}
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setSkinPhotos((prev) => prev.filter((p) => p.id !== photo.id))
                    }
                    className="absolute top-1 right-1 p-1 rounded-full bg-black/60 text-white"
                    aria-label="Xóa ảnh"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </form>
    </Modal>
  );
}
