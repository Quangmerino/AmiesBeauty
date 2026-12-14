import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { AlertTriangle, Camera, Check, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { FormErrorBanner } from '../ui/FormErrorBanner';
import { useToast } from '../ui/Toast';
import type {
  Customer,
  CustomerPhoto,
  CustomerServiceDetail,
  CustomerServiceGroup,
  CustomerSource,
} from '../../types/models';
import {
  CUSTOMER_SERVICE_GROUPS,
  CUSTOMER_SERVICE_GROUP_MAP,
  CUSTOMER_SOURCE_LABELS,
  generateId,
  getEffectiveCustomerServices,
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

function parseCustomTags(raw: string): string[] {
  return raw
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function mergeTagsUnique(existing: string[], incoming: string[]): string[] {
  const seen = new Set(existing.map((t) => t.toLowerCase()));
  const next = [...existing];
  for (const tag of incoming) {
    const key = tag.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      next.push(tag);
    }
  }
  return next;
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
  const [serviceGroups, setServiceGroups] = useState<CustomerServiceGroup[]>(['skincare']);
  const [skinConditions, setSkinConditions] = useState<string[]>([]);
  const [customTag, setCustomTag] = useState('');

  // Skincare detail fields (kept at top-level for backward compatibility)
  const [pathologyNotes, setPathologyNotes] = useState('');
  const [treatmentProtocol, setTreatmentProtocol] = useState('');
  const [homecareNotes, setHomecareNotes] = useState('');
  const [deviceSettings, setDeviceSettings] = useState('');

  // Non-skincare service details
  const [serviceDetails, setServiceDetails] = useState<
    Partial<Record<CustomerServiceGroup, CustomerServiceDetail>>
  >({});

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
    setServiceGroups(getEffectiveCustomerServices(initial));
    setSkinConditions(initial?.skinConditions || []);
    setPathologyNotes(initial?.pathologyNotes || '');
    setTreatmentProtocol(initial?.treatmentProtocol || '');
    setHomecareNotes(initial?.homecareNotes || '');
    setDeviceSettings(initial?.deviceSettings || '');
    setServiceDetails(initial?.serviceDetails || {});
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

  const activePresetSet = useMemo(() => {
    const set = new Set<string>();
    for (const key of serviceGroups) {
      for (const tag of CUSTOMER_SERVICE_GROUP_MAP[key].tags) {
        set.add(tag);
      }
    }
    return set;
  }, [serviceGroups]);

  const customSelectedTags = useMemo(
    () => skinConditions.filter((tag) => !activePresetSet.has(tag)),
    [skinConditions, activePresetSet]
  );

  const toggleServiceGroup = (key: CustomerServiceGroup) => {
    setServiceGroups((prev) => {
      if (prev.includes(key)) {
        if (prev.length === 1) return prev;
        return prev.filter((item) => item !== key);
      }
      return [...prev, key];
    });
  };

  const toggleTag = (tag: string) => {
    setSkinConditions((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const addCustomTag = () => {
    const parsed = parseCustomTags(customTag);
    if (parsed.length === 0) return;
    setSkinConditions((prev) => mergeTagsUnique(prev, parsed));
    setCustomTag('');
  };

  const updateServiceDetail = (
    group: CustomerServiceGroup,
    field: keyof CustomerServiceDetail,
    value: string
  ) => {
    setServiceDetails((prev) => ({
      ...prev,
      [group]: {
        ...(prev[group] || {}),
        [field]: value,
      },
    }));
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

    // Automatically include any custom tag typed into the input even if user didn't click "Thêm"
    const pendingCustom = parseCustomTags(customTag);
    const finalTags =
      pendingCustom.length > 0
        ? mergeTagsUnique(skinConditions, pendingCustom)
        : skinConditions;

    // Clean serviceDetails: keep non-empty entries
    const cleanedDetails: Partial<Record<CustomerServiceGroup, CustomerServiceDetail>> = {};
    for (const [key, detail] of Object.entries(serviceDetails)) {
      if (!detail) continue;
      const conditionNote = detail.conditionNote?.trim() || undefined;
      const preferenceNote = detail.preferenceNote?.trim() || undefined;
      const productOrSpec = detail.productOrSpec?.trim() || undefined;
      if (conditionNote || preferenceNote || productOrSpec) {
        cleanedDetails[key as CustomerServiceGroup] = {
          ...(conditionNote ? { conditionNote } : {}),
          ...(preferenceNote ? { preferenceNote } : {}),
          ...(productOrSpec ? { productOrSpec } : {}),
        };
      }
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
        serviceGroups,
        serviceDetails:
          Object.keys(cleanedDetails).length > 0 ? cleanedDetails : undefined,
        skinConditions: finalTags,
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

  const primaryService = CUSTOMER_SERVICE_GROUP_MAP[serviceGroups[0] || 'skincare'];
  const isOnlySkincare = serviceGroups.length === 1 && serviceGroups[0] === 'skincare';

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
              className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-spa-border text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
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
              className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-spa-border text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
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
              className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-spa-border text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Nguồn khách
            </label>
            <select
              value={source}
              onChange={(e) => setSource(e.target.value as CustomerSource | '')}
              className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-spa-border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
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

        {/* Service Group Selector */}
        <div className="p-3 rounded-2xl bg-spa-cream/60 border border-spa-border space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-bold text-spa-plum flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-spa-rose-deep" />
              <span>Dịch vụ khách sử dụng</span>
            </label>
            <span className="text-[11px] text-spa-muted">Chọn 1 hoặc nhiều</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CUSTOMER_SERVICE_GROUPS.map((grp) => {
              const selected = serviceGroups.includes(grp.key);
              return (
                <button
                  key={grp.key}
                  type="button"
                  onClick={() => toggleServiceGroup(grp.key)}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                    selected
                      ? 'bg-spa-rose text-white border-spa-rose-deep shadow-sm'
                      : 'bg-white text-spa-plum border-spa-border hover:border-spa-rose/50'
                  }`}
                >
                  {selected && <Check className="w-3 h-3" />}
                  <span>{grp.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-red-700 mb-1">
            Lưu ý dị ứng / Chống chỉ định
          </label>
          <input
            value={allergies}
            onChange={(e) => setAllergies(e.target.value)}
            placeholder={primaryService.allergyPlaceholder}
            className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-red-200 bg-red-50/40 text-sm focus:outline-none focus:ring-2 focus:ring-red-300"
          />
        </div>

        {/* Dynamic Tags by Selected Services */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-semibold text-spa-plum">
              Tag tình trạng & nhu cầu
            </label>
            {skinConditions.length > 0 && (
              <span className="text-[11px] font-semibold text-spa-rose-deep">
                Đã chọn {skinConditions.length} tag
              </span>
            )}
          </div>

          <div className="space-y-2.5">
            {serviceGroups.map((groupKey) => {
              const cfg = CUSTOMER_SERVICE_GROUP_MAP[groupKey];
              return (
                <div key={groupKey} className="space-y-1.5">
                  {serviceGroups.length > 1 && (
                    <p className="text-[11px] font-semibold text-spa-muted">
                      {cfg.label}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    {cfg.tags.map((tag) => {
                      const active = skinConditions.includes(tag);
                      return (
                        <button
                          key={`${groupKey}-${tag}`}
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
                </div>
              );
            })}
          </div>

          {/* Custom / extra selected tags so newly added tags are always visible and removable */}
          {customSelectedTags.length > 0 && (
            <div className="p-2.5 rounded-xl bg-rose-50/70 border border-spa-rose/25 space-y-1.5">
              <p className="text-[11px] font-semibold text-spa-rose-deep">
                Tag đã thêm ({customSelectedTags.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {customSelectedTags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-full text-xs font-medium bg-spa-rose text-white"
                  >
                    <span>{tag}</span>
                    <button
                      type="button"
                      onClick={() => toggleTag(tag)}
                      className="p-0.5 rounded-full hover:bg-black/20"
                      aria-label={`Xóa tag ${tag}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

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
              placeholder="Thêm tag khác (VD: Khách VIP, thích yên tĩnh)..."
              className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-spa-border text-xs focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
            />
            <button
              type="button"
              onClick={addCustomTag}
              className="shrink-0 inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-spa-rose-soft text-spa-rose-deep text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Thêm</span>
            </button>
          </div>
        </div>

        {/* Service-specific Detail Fields */}
        <div className="space-y-3">
          {serviceGroups.map((groupKey) => {
            const cfg = CUSTOMER_SERVICE_GROUP_MAP[groupKey];
            const showHeader = serviceGroups.length > 1;

            if (groupKey === 'skincare') {
              return (
                <div
                  key="skincare"
                  className={
                    showHeader
                      ? 'p-3 rounded-2xl bg-spa-cream/40 border border-spa-border space-y-3'
                      : 'space-y-3'
                  }
                >
                  {showHeader && (
                    <p className="text-xs font-bold text-spa-rose-deep">
                      Chi tiết • {cfg.label}
                    </p>
                  )}
                  <div>
                    <label className="block text-xs font-semibold text-spa-plum mb-1">
                      {cfg.fields.conditionLabel}
                    </label>
                    <textarea
                      rows={2}
                      value={pathologyNotes}
                      onChange={(e) => setPathologyNotes(e.target.value)}
                      placeholder={cfg.fields.conditionPlaceholder}
                      className="w-full min-w-0 px-3.5 py-2 rounded-xl border border-spa-border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-spa-plum mb-1">
                      {cfg.fields.preferenceLabel}
                    </label>
                    <textarea
                      rows={2}
                      value={treatmentProtocol}
                      onChange={(e) => setTreatmentProtocol(e.target.value)}
                      placeholder={cfg.fields.preferencePlaceholder}
                      className="w-full min-w-0 px-3.5 py-2 rounded-xl border border-spa-border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-spa-plum mb-1">
                      {cfg.fields.productOrSpecLabel}
                    </label>
                    <input
                      value={homecareNotes}
                      onChange={(e) => setHomecareNotes(e.target.value)}
                      placeholder={cfg.fields.productOrSpecPlaceholder}
                      className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-spa-border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-spa-plum mb-1">
                      {cfg.fields.extraSpecLabel}
                    </label>
                    <input
                      value={deviceSettings}
                      onChange={(e) => setDeviceSettings(e.target.value)}
                      placeholder={cfg.fields.extraSpecPlaceholder}
                      className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-spa-border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
                    />
                  </div>
                </div>
              );
            }

            const detail = serviceDetails[groupKey] || {};
            return (
              <div
                key={groupKey}
                className={
                  showHeader
                    ? 'p-3 rounded-2xl bg-spa-cream/40 border border-spa-border space-y-3'
                    : 'space-y-3'
                }
              >
                {showHeader && (
                  <p className="text-xs font-bold text-spa-rose-deep">
                    Chi tiết • {cfg.label}
                  </p>
                )}
                <div>
                  <label className="block text-xs font-semibold text-spa-plum mb-1">
                    {cfg.fields.conditionLabel}
                  </label>
                  <textarea
                    rows={2}
                    value={detail.conditionNote || ''}
                    onChange={(e) =>
                      updateServiceDetail(groupKey, 'conditionNote', e.target.value)
                    }
                    placeholder={cfg.fields.conditionPlaceholder}
                    className="w-full min-w-0 px-3.5 py-2 rounded-xl border border-spa-border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-spa-plum mb-1">
                    {cfg.fields.preferenceLabel}
                  </label>
                  <input
                    value={detail.preferenceNote || ''}
                    onChange={(e) =>
                      updateServiceDetail(groupKey, 'preferenceNote', e.target.value)
                    }
                    placeholder={cfg.fields.preferencePlaceholder}
                    className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-spa-border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-spa-plum mb-1">
                    {cfg.fields.productOrSpecLabel}
                  </label>
                  <input
                    value={detail.productOrSpec || ''}
                    onChange={(e) =>
                      updateServiceDetail(groupKey, 'productOrSpec', e.target.value)
                    }
                    placeholder={cfg.fields.productOrSpecPlaceholder}
                    className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-spa-border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Photos */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-semibold text-spa-plum">
              {isOnlySkincare
                ? `Hình ảnh tình trạng da (${skinPhotos.length})`
                : `Hình ảnh hồ sơ / mẫu làm (${skinPhotos.length})`}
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
                    alt={photo.caption || 'Ảnh hồ sơ khách hàng'}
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
