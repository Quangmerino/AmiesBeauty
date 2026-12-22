import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { AlertTriangle, Camera, Check, Image as ImageIcon, Plus, Receipt, Sparkles, Trash2, X } from 'lucide-react';
import { Modal, ModalActions } from '../ui/Modal';
import { FormErrorBanner } from '../ui/FormErrorBanner';
import { InitialServiceSection } from './InitialServiceSection';
import {
  Button,
  CheckboxRow,
  Field,
  FieldRow,
  IconButton,
  Input,
  Select,
  Textarea,
  ToggleChip,
} from '../ui/form';
import { useToast } from '../ui/Toast';
import { useApp } from '../../store/AppContext';
import type {
  Customer,
  CustomerPhoto,
  CustomerServiceDetail,
  CustomerServiceGroup,
  CustomerSource,
} from '../../types/models';
import {
  buildInitialServiceAction,
  createEmptyInitialServiceDraft,
  hasInitialServiceInput,
  mapServiceGroupToCategory,
  validateInitialServiceDraft,
  type InitialServiceDraft,
} from '../../utils/initialService';
import {
  CUSTOMER_SERVICE_GROUPS,
  CUSTOMER_SERVICE_GROUP_MAP,
  CUSTOMER_SOURCE_LABELS,
  formatVND,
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
  /**
   * @deprecated Không còn dùng — form sửa hồ sơ KHÔNG quản lý ảnh nữa (tránh xóa nhầm ảnh, S1/L4).
   * Ảnh được thêm/xóa từng cái tại mục "Hình ảnh" trong hồ sơ.
   */
  initialPhotos?: CustomerPhoto[];
  existingCustomers?: Customer[];
  onSave: (customer: Customer) => Promise<void>;
  /** Chạy sau khi lưu khách hàng + dịch vụ/thu chi ban đầu hoàn tất */
  onAfterSave?: (customer: Customer) => void;
}

type ServiceDetails = Partial<Record<CustomerServiceGroup, CustomerServiceDetail>>;

interface FormValues {
  fullName: string;
  phone: string;
  birthday: string;
  source: CustomerSource | '';
  allergies: string;
  serviceGroups: CustomerServiceGroup[];
  skinConditions: string[];
  pathologyNotes: string;
  treatmentProtocol: string;
  homecareNotes: string;
  deviceSettings: string;
  serviceDetails: ServiceDetails;
}

function valuesFromCustomer(initial?: Customer): FormValues {
  return {
    fullName: initial?.fullName || '',
    phone: initial?.phone || '',
    birthday: initial?.birthday || '',
    source: initial?.source || '',
    allergies: initial?.allergies || '',
    serviceGroups: getEffectiveCustomerServices(initial),
    skinConditions: initial?.skinConditions || [],
    pathologyNotes: initial?.pathologyNotes || '',
    treatmentProtocol: initial?.treatmentProtocol || '',
    homecareNotes: initial?.homecareNotes || '',
    deviceSettings: initial?.deviceSettings || '',
    serviceDetails: initial?.serviceDetails || {},
  };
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
  existingCustomers = [],
  onSave,
  onAfterSave,
}: CustomerFormModalProps) {
  const { settings, services, products, today, savePackage, recordQuickSale } = useApp();
  const { showToast } = useToast();
  const isEditing = Boolean(initial);
  const uid = useId();
  const activeTechs = useMemo(
    () => (settings.technicians || []).filter((t) => t.active),
    [settings.technicians]
  );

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
  const [serviceDetails, setServiceDetails] = useState<ServiceDetails>({});

  // Chỉ dùng khi TẠO MỚI: ảnh mới chọn (context chỉ THÊM ảnh, không xóa)
  const [newPhotos, setNewPhotos] = useState<CustomerPhoto[]>([]);
  const [recordInitialService, setRecordInitialService] = useState(true);
  const [initialServiceDraft, setInitialServiceDraft] = useState<InitialServiceDraft>(() =>
    createEmptyInitialServiceDraft(today)
  );
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const wasOpenRef = useRef(false);
  const initialSnapshotRef = useRef('');

  // L1: chỉ reset form khi modal vừa MỞ (false → true), không reset khi `initial` đổi identity
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const v = valuesFromCustomer(initial);
      setFullName(v.fullName);
      setPhone(v.phone);
      setBirthday(v.birthday);
      setSource(v.source);
      setAllergies(v.allergies);
      setServiceGroups(v.serviceGroups);
      setSkinConditions(v.skinConditions);
      setPathologyNotes(v.pathologyNotes);
      setTreatmentProtocol(v.treatmentProtocol);
      setHomecareNotes(v.homecareNotes);
      setDeviceSettings(v.deviceSettings);
      setServiceDetails(v.serviceDetails);
      setNewPhotos([]);
      setRecordInitialService(true);
      setInitialServiceDraft(
        createEmptyInitialServiceDraft(
          today,
          mapServiceGroupToCategory(v.serviceGroups[0]),
          activeTechs[0]?.name || ''
        )
      );
      setCustomTag('');
      setFormError('');
      initialSnapshotRef.current = JSON.stringify(v);
    }
    wasOpenRef.current = open;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const currentValues: FormValues = {
    fullName,
    phone,
    birthday,
    source,
    allergies,
    serviceGroups,
    skinConditions,
    pathologyNotes,
    treatmentProtocol,
    homecareNotes,
    deviceSettings,
    serviceDetails,
  };
  const currentSnapshot = JSON.stringify(currentValues);
  const isDirty =
    open &&
    (currentSnapshot !== initialSnapshotRef.current ||
      newPhotos.length > 0 ||
      customTag.trim().length > 0 ||
      (!isEditing && recordInitialService && hasInitialServiceInput(initialServiceDraft)));

  const duplicateCustomer = useMemo(() => {
    const clean = normalizePhone(phone);
    if (clean.length < 9) return undefined;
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
      let next: CustomerServiceGroup[];
      if (prev.includes(key)) {
        if (prev.length === 1) return prev;
        next = prev.filter((item) => item !== key);
      } else {
        next = [...prev, key];
      }
      if (!isEditing && !hasInitialServiceInput(initialServiceDraft)) {
        setInitialServiceDraft((d) => ({
          ...d,
          category: mapServiceGroupToCategory(next[0]),
        }));
      }
      return next;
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
    let failed = 0;
    let lastError: unknown = null;
    try {
      const added: CustomerPhoto[] = [];
      for (const file of files) {
        try {
          const dataUrl = await compressImageFile(file);
          added.push({
            id: generateId('photo'),
            dataUrl,
            takenAt: todayISO(),
            tag: 'before',
          });
        } catch (err) {
          failed += 1;
          lastError = err;
        }
      }
      if (added.length > 0) setNewPhotos((prev) => [...added, ...prev]);
      if (failed > 0) {
        showToast(
          failed === files.length
            ? getFriendlyErrorMessage(lastError)
            : `Không xử lý được ${failed} ảnh: ${getFriendlyErrorMessage(lastError)}`,
          'error'
        );
      }
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const fail = (msg: string) => {
    setFormError(msg);
    showToast(msg, 'error');
  };

  const handleSubmit = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (saving || uploadingPhoto) return;
    setFormError('');
    if (fullName.trim().length < 2) {
      fail('Vui lòng nhập họ và tên khách hàng (ít nhất 2 ký tự).');
      return;
    }
    if (
      duplicateCustomer &&
      !window.confirm(
        `Số điện thoại ${phone} đã thuộc về khách "${duplicateCustomer.fullName}". Bạn vẫn muốn lưu hồ sơ này?`
      )
    ) {
      return;
    }
    const shouldSaveInitialService =
      !isEditing && recordInitialService && hasInitialServiceInput(initialServiceDraft);
    if (shouldSaveInitialService) {
      const svcErr = validateInitialServiceDraft(initialServiceDraft, today);
      if (svcErr) {
        fail(svcErr);
        return;
      }
    }

    // Tự thêm tag đang gõ dở dù chưa bấm "Thêm"
    const pendingCustom = parseCustomTags(customTag);
    const finalTags =
      pendingCustom.length > 0 ? mergeTagsUnique(skinConditions, pendingCustom) : skinConditions;

    // Clean serviceDetails: keep non-empty entries
    const cleanedDetails: ServiceDetails = {};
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

    const now = new Date().toISOString();
    const editedFields = {
      fullName: fullName.trim(),
      phone: phone.trim(),
      birthday: birthday || undefined,
      source: source || undefined,
      allergies: allergies.trim() || undefined,
      serviceGroups,
      serviceDetails: Object.keys(cleanedDetails).length > 0 ? cleanedDetails : undefined,
      skinConditions: finalTags,
      pathologyNotes: pathologyNotes.trim(),
      treatmentProtocol: treatmentProtocol.trim(),
      homecareNotes: homecareNotes.trim() || undefined,
      deviceSettings: deviceSettings.trim() || undefined,
    };

    // S4: khi sửa, giữ toàn bộ trường hệ thống (lastVisitDate, createdAt, trường lạ...)
    // S1/L4: khi sửa KHÔNG gửi ảnh; khi tạo chỉ gửi ảnh mới
    const customer: Customer = initial
      ? { ...initial, ...editedFields, skinPhotos: undefined, updatedAt: now }
      : {
          id: generateId('cust'),
          ...editedFields,
          skinPhotos: newPhotos.length > 0 ? newPhotos : undefined,
          lastVisitDate: shouldSaveInitialService ? initialServiceDraft.date : undefined,
          createdAt: now,
          updatedAt: now,
        };

    setSaving(true);
    try {
      await onSave(customer);
      if (shouldSaveInitialService) {
        try {
          const action = buildInitialServiceAction(customer, initialServiceDraft);
          if (action.kind === 'quick_sale' && action.quickSale) {
            await recordQuickSale(action.quickSale);
            showToast(
              `Đã ghi doanh thu ${formatVND(action.paidAmount)} cho ${customer.fullName}`,
              'success'
            );
          } else if (action.pkg) {
            await savePackage(action.pkg, action.initialPayment, action.initialSession);
            if (action.paidAmount > 0 && action.remainingDebt > 0) {
              showToast(
                `Đã ghi thu ${formatVND(action.paidAmount)} và công nợ ${formatVND(action.remainingDebt)} cho ${customer.fullName}`,
                'success'
              );
            } else if (action.remainingDebt > 0) {
              showToast(
                `Đã tự động ghi công nợ ${formatVND(action.remainingDebt)} cho ${customer.fullName}`,
                'success'
              );
            } else if (action.paidAmount > 0) {
              showToast(
                `Đã tạo gói và ghi thu ${formatVND(action.paidAmount)} cho ${customer.fullName}`,
                'success'
              );
            }
          }
        } catch (svcErr) {
          showToast(
            `Đã lưu hồ sơ khách nhưng chưa tạo được dịch vụ/thu chi: ${getFriendlyErrorMessage(svcErr)}`,
            'error'
          );
        }
      }
      onClose();
      onAfterSave?.(customer);
    } catch (err) {
      fail(getFriendlyErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const primaryService = CUSTOMER_SERVICE_GROUP_MAP[serviceGroups[0] || 'skincare'];
  const isOnlySkincare = serviceGroups.length === 1 && serviceGroups[0] === 'skincare';
  const fid = (name: string) => `${uid}-${name}`;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? 'Cập nhật hồ sơ khách hàng' : 'Thêm khách hàng mới'}
      busy={saving}
      confirmCloseMessage={isDirty ? 'Bạn có thay đổi chưa lưu. Đóng và bỏ các thay đổi này?' : undefined}
      footer={
        <div className="space-y-2">
          <FormErrorBanner message={formError} />
          <ModalActions>
            <Button variant="outline" onClick={onClose} disabled={saving}>
              Hủy
            </Button>
            <Button
              onClick={() => handleSubmit()}
              loading={saving}
              disabled={uploadingPhoto}
            >
              {saving ? 'Đang lưu...' : uploadingPhoto ? 'Đang xử lý ảnh...' : 'Lưu hồ sơ'}
            </Button>
          </ModalActions>
        </div>
      }
    >
      <form id="customer-form" noValidate onSubmit={handleSubmit} className="space-y-4">
        <FieldRow>
          <Field label="Họ và tên" htmlFor={fid('name')} required>
            <Input
              id={fid('name')}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="VD: Nguyễn Minh Anh"
              autoComplete="off"
            />
          </Field>
          <Field label="Số điện thoại (tùy chọn)" htmlFor={fid('phone')}>
            <Input
              id={fid('phone')}
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="090xxxxxxx"
            />
          </Field>
        </FieldRow>

        {duplicateCustomer && (
          <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2 text-xs text-amber-800">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
            <span className="min-w-0 break-words">
              SĐT này đã tồn tại trong hồ sơ của <strong>{duplicateCustomer.fullName}</strong>.
            </span>
          </div>
        )}

        <FieldRow>
          <Field label="Ngày sinh" htmlFor={fid('birthday')}>
            <Input
              id={fid('birthday')}
              type="date"
              value={birthday}
              max={todayISO()}
              onChange={(e) => setBirthday(e.target.value)}
            />
          </Field>
          <Field label="Nguồn khách" htmlFor={fid('source')}>
            <Select
              id={fid('source')}
              value={source}
              onChange={(e) => setSource(e.target.value as CustomerSource | '')}
            >
              <option value="">-- Chọn nguồn --</option>
              {Object.entries(CUSTOMER_SOURCE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
        </FieldRow>

        {/* Service Group Selector */}
        <div className="p-3 rounded-2xl bg-spa-cream/60 border border-spa-border space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <p className="text-xs font-bold text-spa-plum flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-spa-rose-deep" />
              <span>Dịch vụ khách sử dụng</span>
            </p>
            <span className="text-xs text-spa-muted">Chọn 1 hoặc nhiều</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {CUSTOMER_SERVICE_GROUPS.map((grp) => {
              const selected = serviceGroups.includes(grp.key);
              return (
                <ToggleChip key={grp.key} active={selected} onClick={() => toggleServiceGroup(grp.key)}>
                  <span className="inline-flex items-center gap-1">
                    {selected && <Check className="w-3.5 h-3.5" />}
                    <span>{grp.label}</span>
                  </span>
                </ToggleChip>
              );
            })}
          </div>
        </div>

        {/* Dịch vụ & thanh toán hôm nay — chỉ khi tạo khách mới, tự động tạo thu nhập / công nợ */}
        {!isEditing && (
          <div className="min-w-0 p-3 rounded-2xl bg-spa-cream/60 border border-spa-border space-y-3">
            <CheckboxRow
              checked={recordInitialService}
              onChange={(checked) => {
                setRecordInitialService(checked);
                if (formError) setFormError('');
              }}
            >
              <span className="inline-flex items-center gap-1.5 font-semibold text-spa-plum">
                <Receipt className="w-4 h-4 text-spa-rose-deep shrink-0" />
                <span>Dịch vụ &amp; giá tiền sử dụng hôm nay</span>
              </span>
              <span className="block text-xs text-spa-muted mt-0.5">
                Tự động cập nhật thống kê thu nhập và công nợ (nếu trả thiếu). Bỏ trống hoặc bỏ chọn nếu chỉ lưu hồ sơ.
              </span>
            </CheckboxRow>

            {recordInitialService && (
              <div className="min-w-0 pt-2.5 border-t border-spa-border/70">
                <InitialServiceSection
                  value={initialServiceDraft}
                  onChange={setInitialServiceDraft}
                  services={services}
                  products={products}
                  technicians={settings.technicians || []}
                  today={today}
                  onClearError={() => {
                    if (formError) setFormError('');
                  }}
                />
              </div>
            )}
          </div>
        )}

        <Field label="Lưu ý dị ứng / Chống chỉ định" htmlFor={fid('allergy')}>
          <Input
            id={fid('allergy')}
            value={allergies}
            onChange={(e) => setAllergies(e.target.value)}
            placeholder={primaryService.allergyPlaceholder}
            className="border-red-200 bg-red-50/40"
          />
        </Field>

        {/* Dynamic Tags by Selected Services */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-spa-plum">Tag tình trạng &amp; nhu cầu</p>
            {skinConditions.length > 0 && (
              <span className="text-xs font-semibold text-spa-rose-deep">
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
                    <p className="text-xs font-semibold text-spa-muted">{cfg.label}</p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {cfg.tags.map((tag) => (
                      <ToggleChip
                        key={`${groupKey}-${tag}`}
                        active={skinConditions.includes(tag)}
                        onClick={() => toggleTag(tag)}
                      >
                        {tag}
                      </ToggleChip>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Custom / extra selected tags so newly added tags are always visible and removable */}
          {customSelectedTags.length > 0 && (
            <div className="p-2.5 rounded-xl bg-rose-50/70 border border-spa-rose/25 space-y-1.5">
              <p className="text-xs font-semibold text-spa-rose-deep">
                Tag đã thêm ({customSelectedTags.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {customSelectedTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    aria-label={`Xóa tag ${tag}`}
                    className="inline-flex items-center gap-1 h-9 max-w-full pl-3 pr-2 rounded-full text-xs font-medium bg-spa-rose text-white"
                  >
                    <span className="truncate">{tag}</span>
                    <X className="w-3.5 h-3.5 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex gap-2">
            <div className="flex-1 min-w-0">
              <Input
                aria-label="Thêm tag khác"
                value={customTag}
                onChange={(e) => setCustomTag(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomTag();
                  }
                }}
                placeholder="Thêm tag khác (VD: Khách VIP)..."
              />
            </div>
            <Button variant="soft" onClick={addCustomTag} leftIcon={<Plus className="w-4 h-4" />}>
              Thêm
            </Button>
          </div>
        </div>

        {/* Service-specific Detail Fields */}
        <div className="space-y-3">
          {serviceGroups.map((groupKey) => {
            const cfg = CUSTOMER_SERVICE_GROUP_MAP[groupKey];
            const showHeader = serviceGroups.length > 1;
            const wrapClass = showHeader
              ? 'p-3 rounded-2xl bg-spa-cream/40 border border-spa-border space-y-3'
              : 'space-y-3';

            if (groupKey === 'skincare') {
              return (
                <div key="skincare" className={wrapClass}>
                  {showHeader && (
                    <p className="text-xs font-bold text-spa-rose-deep">Chi tiết • {cfg.label}</p>
                  )}
                  <Field label={cfg.fields.conditionLabel} htmlFor={fid('sk-cond')}>
                    <Textarea
                      id={fid('sk-cond')}
                      rows={2}
                      value={pathologyNotes}
                      onChange={(e) => setPathologyNotes(e.target.value)}
                      placeholder={cfg.fields.conditionPlaceholder}
                    />
                  </Field>
                  <Field label={cfg.fields.preferenceLabel} htmlFor={fid('sk-pref')}>
                    <Textarea
                      id={fid('sk-pref')}
                      rows={2}
                      value={treatmentProtocol}
                      onChange={(e) => setTreatmentProtocol(e.target.value)}
                      placeholder={cfg.fields.preferencePlaceholder}
                    />
                  </Field>
                  <Field label={cfg.fields.productOrSpecLabel} htmlFor={fid('sk-prod')}>
                    <Input
                      id={fid('sk-prod')}
                      value={homecareNotes}
                      onChange={(e) => setHomecareNotes(e.target.value)}
                      placeholder={cfg.fields.productOrSpecPlaceholder}
                    />
                  </Field>
                  <Field label={cfg.fields.extraSpecLabel} htmlFor={fid('sk-extra')}>
                    <Input
                      id={fid('sk-extra')}
                      value={deviceSettings}
                      onChange={(e) => setDeviceSettings(e.target.value)}
                      placeholder={cfg.fields.extraSpecPlaceholder}
                    />
                  </Field>
                </div>
              );
            }

            const detail = serviceDetails[groupKey] || {};
            return (
              <div key={groupKey} className={wrapClass}>
                {showHeader && (
                  <p className="text-xs font-bold text-spa-rose-deep">Chi tiết • {cfg.label}</p>
                )}
                <Field label={cfg.fields.conditionLabel} htmlFor={fid(`${groupKey}-cond`)}>
                  <Textarea
                    id={fid(`${groupKey}-cond`)}
                    rows={2}
                    value={detail.conditionNote || ''}
                    onChange={(e) => updateServiceDetail(groupKey, 'conditionNote', e.target.value)}
                    placeholder={cfg.fields.conditionPlaceholder}
                  />
                </Field>
                <Field label={cfg.fields.preferenceLabel} htmlFor={fid(`${groupKey}-pref`)}>
                  <Input
                    id={fid(`${groupKey}-pref`)}
                    value={detail.preferenceNote || ''}
                    onChange={(e) => updateServiceDetail(groupKey, 'preferenceNote', e.target.value)}
                    placeholder={cfg.fields.preferencePlaceholder}
                  />
                </Field>
                <Field label={cfg.fields.productOrSpecLabel} htmlFor={fid(`${groupKey}-prod`)}>
                  <Input
                    id={fid(`${groupKey}-prod`)}
                    value={detail.productOrSpec || ''}
                    onChange={(e) => updateServiceDetail(groupKey, 'productOrSpec', e.target.value)}
                    placeholder={cfg.fields.productOrSpecPlaceholder}
                  />
                </Field>
              </div>
            );
          })}
        </div>

        {/* Photos — chỉ khi tạo mới. Khi sửa: quản lý ảnh tại mục Hình ảnh của hồ sơ (S1/L4) */}
        {isEditing ? (
          <div className="p-3 rounded-xl bg-spa-cream/60 border border-dashed border-spa-border flex items-start gap-2 text-xs text-spa-muted">
            <ImageIcon className="w-4 h-4 shrink-0 mt-0.5 text-spa-rose-deep" />
            <span>Quản lý ảnh tại mục Hình ảnh trong hồ sơ.</span>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="text-xs font-semibold text-spa-plum">
                {isOnlySkincare
                  ? `Hình ảnh tình trạng da (${newPhotos.length})`
                  : `Hình ảnh hồ sơ / mẫu làm (${newPhotos.length})`}
              </p>
              <Button
                size="sm"
                variant="soft"
                onClick={() => fileInputRef.current?.click()}
                loading={uploadingPhoto}
                leftIcon={<Camera className="w-4 h-4" />}
              >
                {uploadingPhoto ? 'Đang xử lý...' : 'Tải ảnh'}
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handlePhotoUpload}
                className="hidden"
              />
            </div>
            {newPhotos.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {newPhotos.map((photo) => (
                  <div
                    key={photo.id}
                    className="relative rounded-xl overflow-hidden border border-spa-border bg-spa-cream aspect-square"
                  >
                    <img
                      src={photo.dataUrl}
                      alt={photo.caption || 'Ảnh hồ sơ khách hàng'}
                      className="w-full h-full object-cover"
                    />
                    <IconButton
                      label="Bỏ ảnh này"
                      variant="danger"
                      onClick={() => setNewPhotos((prev) => prev.filter((p) => p.id !== photo.id))}
                      className="absolute top-1 right-1 shadow-sm"
                    >
                      <Trash2 className="w-4 h-4" />
                    </IconButton>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </form>
    </Modal>
  );
}
