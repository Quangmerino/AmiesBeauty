import { useId, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Camera,
  ClipboardPaste,
  Edit3,
  Globe,
  Loader2,
  Package,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Modal, ModalActions } from '../components/ui/Modal';
import { FormErrorBanner } from '../components/ui/FormErrorBanner';
import { EmptyState } from '../components/ui/EmptyState';
import {
  Button,
  CheckboxRow,
  Field,
  FieldRow,
  IconButton,
  Input,
  MoneyInput,
  NumberInput,
  Segmented,
  Select,
  Textarea,
} from '../components/ui/form';
import { useToast } from '../components/ui/Toast';
import { useApp } from '../store/AppContext';
import type { ServiceCategory, ServiceOffer, ServiceTemplate, SpaProduct } from '../types/models';
import { CATEGORY_LABELS, formatVND, generateId } from '../utils/format';
import { getFriendlyErrorMessage } from '../utils/errors';
import { compressImageFile } from '../utils/image';

type CatalogTab = 'services' | 'products';

const PRODUCT_CATEGORIES = [
  'Chăm sóc da',
  'Điều trị mụn',
  'Kem chống nắng',
  'Phục hồi / Serum',
  'Làm sạch da',
  'Sản phẩm khác',
];

/* ------------------------------ OFFERS (L25) ------------------------------ */

interface OfferRow {
  key: string;
  label: string;
  sessions: number;
  price: number;
  featured: boolean;
}

function newOfferRow(partial: Partial<OfferRow> = {}): OfferRow {
  return {
    key: generateId('offer'),
    label: '',
    sessions: 0,
    price: 0,
    featured: false,
    ...partial,
  };
}

function isBlankOffer(row: OfferRow): boolean {
  return !row.label.trim() && !row.sessions && !row.price;
}

/** Kiểm tra bảng ưu đãi: trả về danh sách hợp lệ + số thứ tự các dòng lỗi (bắt đầu từ 1) */
function validateOfferRows(rows: OfferRow[]): { offers: ServiceOffer[]; invalidLines: number[] } {
  const offers: ServiceOffer[] = [];
  const invalidLines: number[] = [];
  rows.forEach((row, idx) => {
    if (isBlankOffer(row)) return;
    const sessions = Math.floor(row.sessions);
    const price = Math.floor(row.price);
    if (!(sessions >= 1) || !(price >= 1)) {
      invalidLines.push(idx + 1);
      return;
    }
    offers.push({
      label: row.label.trim() || `${sessions} buổi`,
      sessions,
      price,
      ...(row.featured ? { featured: true } : {}),
    });
  });
  return { offers, invalidLines };
}

/**
 * Đọc nhanh nhiều dòng "Tên gói, Số buổi, Giá".
 * - Tên gói có thể chứa dấu phẩy (lấy 2 cột cuối làm số buổi / giá)
 * - Giá chấp nhận 2400000 · 2.400.000 · 2,400,000đ
 */
const OFFER_LINE_RE =
  /^(?:(.*?)\s*,\s*)?(\d+)\s*(?:buổi)?\s*,\s*(\d{1,3}(?:[.,\s]\d{3})+|\d+)\s*(?:đ|₫|vnđ|vnd|đồng)?\s*$/i;

function parseOffersText(text: string): { rows: OfferRow[]; invalidLines: number[] } {
  const rows: OfferRow[] = [];
  const invalidLines: number[] = [];
  text.split(/\r?\n/).forEach((raw, idx) => {
    const line = raw.trim();
    if (!line) return;
    const m = OFFER_LINE_RE.exec(line);
    if (!m) {
      invalidLines.push(idx + 1);
      return;
    }
    const sessions = Number(m[2]);
    const price = Number(m[3].replace(/\D/g, ''));
    if (!(sessions >= 1) || !(price >= 1)) {
      invalidLines.push(idx + 1);
      return;
    }
    rows.push(newOfferRow({ label: (m[1] || '').trim(), sessions, price }));
  });
  return { rows, invalidLines };
}

function OffersEditor({
  rows,
  onChange,
  invalidLines,
  onPasteError,
}: {
  rows: OfferRow[];
  onChange: (rows: OfferRow[]) => void;
  invalidLines: number[];
  onPasteError: (msg: string) => void;
}) {
  const [showPaste, setShowPaste] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const pasteId = useId();

  const update = (key: string, patch: Partial<OfferRow>) =>
    onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const handleImportPaste = () => {
    const { rows: parsed, invalidLines: bad } = parseOffersText(pasteText);
    if (bad.length > 0) {
      onPasteError(
        `Dòng ${bad.join(', ')} chưa đúng dạng "Tên gói, Số buổi, Giá" hoặc thiếu số buổi/giá. Hãy sửa rồi bấm Thêm lại.`
      );
      return;
    }
    if (parsed.length === 0) {
      onPasteError('Chưa có dòng ưu đãi nào để thêm.');
      return;
    }
    onChange([...rows.filter((r) => !isBlankOffer(r)), ...parsed]);
    setPasteText('');
    setShowPaste(false);
    onPasteError('');
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-spa-plum">Bảng gói ưu đãi trên Web</p>
        <Button
          size="sm"
          variant="ghost"
          leftIcon={<ClipboardPaste className="w-4 h-4" />}
          onClick={() => setShowPaste((v) => !v)}
        >
          {showPaste ? 'Đóng dán nhanh' : 'Dán nhanh'}
        </Button>
      </div>

      {showPaste && (
        <div className="p-3 rounded-xl bg-spa-cream border border-spa-border space-y-2">
          <Field
            label="Mỗi dòng: Tên gói, Số buổi, Giá"
            htmlFor={pasteId}
            hint="Giá có thể gõ 2400000, 2.400.000 hoặc 2,400,000đ."
          >
            <Textarea
              id={pasteId}
              rows={3}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={'Lẻ 1 buổi, 1, 450.000\nCombo 5+1, tặng mask, 6, 2.400.000'}
            />
          </Field>
          <Button size="sm" variant="soft" onClick={handleImportPaste}>
            Thêm vào bảng
          </Button>
        </div>
      )}

      {rows.length === 0 && (
        <p className="text-xs text-spa-muted">
          Chưa có gói ưu đãi. Web sẽ hiển thị giá mặc định của dịch vụ.
        </p>
      )}

      {rows.map((row, idx) => {
        const invalid = invalidLines.includes(idx + 1);
        return (
          <div
            key={row.key}
            className={`p-3 rounded-xl border space-y-2 ${
              invalid ? 'border-red-300 bg-red-50/40' : 'border-spa-border bg-white'
            }`}
          >
            <div className="flex items-end gap-2">
              <Field label={`Gói ${idx + 1} · Tên gói`} className="flex-1">
                <Input
                  value={row.label}
                  onChange={(e) => update(row.key, { label: e.target.value })}
                  placeholder={row.sessions ? `${row.sessions} buổi` : 'VD: Combo 5+1'}
                  aria-label={`Tên gói ${idx + 1}`}
                />
              </Field>
              <IconButton
                label={`Xóa gói ${idx + 1}`}
                variant="danger"
                onClick={() => onChange(rows.filter((r) => r.key !== row.key))}
              >
                <X className="w-4 h-4" />
              </IconButton>
            </div>
            <FieldRow>
              <Field label="Số buổi" required>
                <NumberInput
                  value={row.sessions}
                  onValueChange={(v) => update(row.key, { sessions: v })}
                  invalid={invalid && !(row.sessions >= 1)}
                  placeholder="VD: 6"
                  aria-label={`Số buổi gói ${idx + 1}`}
                />
              </Field>
              <Field label="Giá (VNĐ)" required>
                <MoneyInput
                  value={row.price}
                  onValueChange={(v) => update(row.key, { price: v })}
                  invalid={invalid && !(row.price >= 1)}
                  placeholder="VD: 2.400.000"
                  aria-label={`Giá gói ${idx + 1}`}
                />
              </Field>
            </FieldRow>
            <CheckboxRow
              checked={row.featured}
              onChange={(checked) => update(row.key, { featured: checked })}
            >
              Đánh dấu nổi bật
            </CheckboxRow>
          </div>
        );
      })}

      <Button
        size="sm"
        variant="outline"
        leftIcon={<Plus className="w-4 h-4" />}
        onClick={() => onChange([...rows, newOfferRow()])}
      >
        Thêm gói ưu đãi
      </Button>
    </div>
  );
}

/* ------------------------------- PUBLISH SWITCH ------------------------------ */

function PublishSwitch({
  checked,
  busy,
  disabled,
  onToggle,
}: {
  checked: boolean;
  busy: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={onToggle}
      className="inline-flex items-center gap-2 min-h-[44px] min-w-0 text-xs font-semibold text-spa-plum disabled:opacity-60"
    >
      <span
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
          checked ? 'bg-emerald-500' : 'bg-stone-300'
        }`}
      >
        <span
          className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0.5'
          }`}
        />
      </span>
      <span className="truncate">
        {busy ? 'Đang cập nhật...' : checked ? 'Đang hiện trên Web' : 'Bật hiện lên Web'}
      </span>
    </button>
  );
}

/* ---------------------------------- PAGE ---------------------------------- */

export function CatalogPage() {
  const {
    settings,
    services,
    products,
    saveSettings,
    saveService,
    deleteService,
    saveProduct,
    deleteProduct,
    cleanupPublicCatalog,
  } = useApp();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const ids = {
    srvName: useId(),
    srvCat: useId(),
    srvPrice: useId(),
    srvSessions: useId(),
    srvCycle: useId(),
    srvDuration: useId(),
    srvDesc: useId(),
    srvImage: useId(),
    srvPriority: useId(),
    prodName: useId(),
    prodCat: useId(),
    prodSize: useId(),
    prodPrice: useId(),
    prodPriority: useId(),
    prodDesc: useId(),
    prodImage: useId(),
  };

  const [tab, setTab] = useState<CatalogTab>('services');

  // Service modal state
  const [showServiceModal, setShowServiceModal] = useState(false);
  const [editingSrv, setEditingSrv] = useState<ServiceTemplate | null>(null);
  const [srvName, setSrvName] = useState('');
  const [srvCat, setSrvCat] = useState<ServiceCategory>('skincare');
  const [srvPrice, setSrvPrice] = useState(2000000);
  const [srvSessions, setSrvSessions] = useState(6);
  const [srvCycle, setSrvCycle] = useState(14);
  const [srvDuration, setSrvDuration] = useState(60);
  const [srvDesc, setSrvDesc] = useState('');
  const [srvImage, setSrvImage] = useState('');
  const [srvPriority, setSrvPriority] = useState(0);
  const [srvPublished, setSrvPublished] = useState(true);
  const [srvOffers, setSrvOffers] = useState<OfferRow[]>([]);
  const [offerInvalidLines, setOfferInvalidLines] = useState<number[]>([]);
  const srvFileRef = useRef<HTMLInputElement>(null);

  // Product modal state
  const [showProductModal, setShowProductModal] = useState(false);
  const [editingProd, setEditingProd] = useState<SpaProduct | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodCat, setProdCat] = useState(PRODUCT_CATEGORIES[0]);
  const [prodPrice, setProdPrice] = useState(450000);
  const [prodSize, setProdSize] = useState('');
  const [prodDesc, setProdDesc] = useState('');
  const [prodImage, setProdImage] = useState('');
  const [prodPriority, setProdPriority] = useState(0);
  const [prodPublished, setProdPublished] = useState(true);
  const prodFileRef = useRef<HTMLInputElement>(null);

  const [saving, setSaving] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [syncingAll, setSyncingAll] = useState(false);
  const [srvError, setSrvError] = useState('');
  const [prodError, setProdError] = useState('');

  const publishedServicesCount = useMemo(
    () => services.filter((s) => s.isPublished).length,
    [services]
  );
  const publishedProductsCount = useMemo(
    () => products.filter((p) => p.isPublished).length,
    [products]
  );

  // Danh mục sản phẩm hiện có (giữ cả danh mục cũ không nằm trong danh sách mặc định)
  const productCategoryOptions = useMemo(() => {
    const set = new Set(PRODUCT_CATEGORIES);
    if (prodCat) set.add(prodCat);
    return Array.from(set);
  }, [prodCat]);

  const openAddService = () => {
    setEditingSrv(null);
    setSrvName('');
    setSrvCat('skincare');
    setSrvPrice(2000000);
    setSrvSessions(6);
    setSrvCycle(14);
    setSrvDuration(60);
    setSrvDesc('');
    setSrvImage('');
    setSrvPriority(0);
    setSrvPublished(true);
    setSrvOffers([]);
    setOfferInvalidLines([]);
    setSrvError('');
    setShowServiceModal(true);
  };

  const openEditService = (s: ServiceTemplate) => {
    setEditingSrv(s);
    setSrvName(s.name);
    setSrvCat(s.category);
    setSrvPrice(s.defaultPrice);
    setSrvSessions(s.defaultSessions);
    setSrvCycle(s.defaultCycleDays);
    setSrvDuration(s.durationMinutes || 60);
    setSrvDesc(s.publicDescription || '');
    setSrvImage(s.imageUrl || '');
    setSrvPriority(s.displayPriority || 0);
    setSrvPublished(Boolean(s.isPublished));
    setSrvOffers(
      (s.publicOffers || []).map((o) =>
        newOfferRow({
          label: o.label || '',
          sessions: Number(o.sessions) || 0,
          price: Number(o.price) || 0,
          featured: Boolean(o.featured),
        })
      )
    );
    setOfferInvalidLines([]);
    setSrvError('');
    setShowServiceModal(true);
  };

  const failSrv = (msg: string) => {
    setSrvError(msg);
    showToast(msg, 'error');
  };

  const handleSaveService = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (saving || imageBusy) return;
    setSrvError('');
    if (!srvName.trim()) {
      failSrv('Vui lòng nhập tên dịch vụ.');
      return;
    }
    if (srvPrice < 0 || !Number.isFinite(srvPrice)) {
      failSrv('Giá dịch vụ không hợp lệ.');
      return;
    }
    if (srvSessions < 1 || srvCycle < 1) {
      failSrv('Số buổi và chu kỳ phải lớn hơn hoặc bằng 1.');
      return;
    }
    if (srvDuration < 15) {
      failSrv('Thời lượng mỗi buổi tối thiểu 15 phút.');
      return;
    }
    const { offers, invalidLines } = validateOfferRows(srvOffers);
    setOfferInvalidLines(invalidLines);
    if (invalidLines.length > 0) {
      failSrv(
        `Gói ưu đãi số ${invalidLines.join(', ')} thiếu số buổi hoặc giá (phải lớn hơn 0). Hãy nhập đủ hoặc xóa dòng đó.`
      );
      return;
    }

    setSaving(true);
    try {
      await saveService({
        id: editingSrv?.id || generateId('srv'),
        name: srvName.trim(),
        category: srvCat,
        defaultPrice: Math.max(0, srvPrice),
        defaultSessions: Math.max(1, srvSessions),
        defaultCycleDays: Math.max(1, srvCycle),
        durationMinutes: Math.max(15, srvDuration),
        publicDescription: srvDesc.trim() || undefined,
        imageUrl: srvImage.trim() || undefined,
        displayPriority: srvPriority,
        isPublished: srvPublished,
        publicOffers: offers.length > 0 ? offers : undefined,
      });
      showToast(
        editingSrv ? 'Đã cập nhật dịch vụ thành công' : 'Đã thêm dịch vụ mới thành công',
        'success'
      );
      setShowServiceModal(false);
    } catch (err) {
      failSrv(getFriendlyErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openAddProduct = () => {
    setEditingProd(null);
    setProdName('');
    setProdCat(PRODUCT_CATEGORIES[0]);
    setProdPrice(450000);
    setProdSize('');
    setProdDesc('');
    setProdImage('');
    setProdPriority(0);
    setProdPublished(true);
    setProdError('');
    setShowProductModal(true);
  };

  const openEditProduct = (p: SpaProduct) => {
    setEditingProd(p);
    setProdName(p.name);
    setProdCat(p.category || PRODUCT_CATEGORIES[0]);
    setProdPrice(p.price);
    setProdSize(p.size || '');
    setProdDesc(p.description || '');
    setProdImage(p.imageUrl || '');
    setProdPriority(p.displayPriority || 0);
    setProdPublished(p.isPublished);
    setProdError('');
    setShowProductModal(true);
  };

  const failProd = (msg: string) => {
    setProdError(msg);
    showToast(msg, 'error');
  };

  const handleSaveProduct = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (saving || imageBusy) return;
    setProdError('');
    if (!prodName.trim()) {
      failProd('Vui lòng nhập tên sản phẩm.');
      return;
    }
    if (prodPrice < 0 || !Number.isFinite(prodPrice)) {
      failProd('Giá sản phẩm không hợp lệ.');
      return;
    }

    setSaving(true);
    try {
      await saveProduct({
        id: editingProd?.id || generateId('prod'),
        name: prodName.trim(),
        category: prodCat.trim() || 'Chăm sóc da',
        description: prodDesc.trim(),
        price: Math.max(0, prodPrice),
        size: prodSize.trim() || undefined,
        imageUrl: prodImage.trim() || undefined,
        displayPriority: prodPriority,
        isPublished: prodPublished,
        updatedAt: new Date().toISOString(),
      });
      showToast(
        editingProd ? 'Đã cập nhật sản phẩm thành công' : 'Đã thêm sản phẩm mới thành công',
        'success'
      );
      setShowProductModal(false);
    } catch (err) {
      failProd(getFriendlyErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleImagePick = async (
    e: ChangeEvent<HTMLInputElement>,
    setter: (val: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageBusy(true);
    try {
      const dataUrl = await compressImageFile(file, 800, 0.75);
      setter(dataUrl);
      showToast('Đã nén & gắn ảnh', 'success');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setImageBusy(false);
      e.target.value = '';
    }
  };

  const toggleServicePublish = async (s: ServiceTemplate) => {
    if (togglingId || syncingAll) return;
    setTogglingId(s.id);
    const nextState = !s.isPublished;
    try {
      await saveService({ ...s, isPublished: nextState });
      showToast(
        nextState
          ? `Đã bật hiển thị "${s.name}" lên Website`
          : `Đã ẩn "${s.name}" khỏi Website`,
        'success'
      );
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const toggleProductPublish = async (p: SpaProduct) => {
    if (togglingId || syncingAll) return;
    setTogglingId(p.id);
    const nextState = !p.isPublished;
    try {
      await saveProduct({
        ...p,
        isPublished: nextState,
        updatedAt: new Date().toISOString(),
      });
      showToast(
        nextState
          ? `Đã bật hiển thị "${p.name}" lên Website`
          : `Đã ẩn "${p.name}" khỏi Website`,
        'success'
      );
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const handleDeleteService = async (s: ServiceTemplate) => {
    if (deletingId) return;
    if (
      !window.confirm(
        `Xóa dịch vụ "${s.name}"?\nDịch vụ sẽ bị gỡ khỏi Website. Các gói khách đã mua vẫn giữ nguyên.`
      )
    ) {
      return;
    }
    setDeletingId(s.id);
    try {
      await deleteService(s.id);
      showToast(`Đã xóa dịch vụ "${s.name}"`, 'success');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const handleDeleteProduct = async (p: SpaProduct) => {
    if (deletingId) return;
    if (!window.confirm(`Xóa sản phẩm "${p.name}"?\nSản phẩm sẽ bị gỡ khỏi Website.`)) return;
    setDeletingId(p.id);
    try {
      await deleteProduct(p.id);
      showToast(`Đã xóa sản phẩm "${p.name}"`, 'success');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setDeletingId(null);
    }
  };

  /** L29 + W5: đồng bộ toàn bộ + thông tin liên hệ + dọn mục thừa trên web */
  const handleSyncAllToWebsite = async () => {
    if (syncingAll || togglingId) return;
    const tasks: { name: string; run: () => Promise<void> }[] = [
      { name: 'Thông tin liên hệ Spa', run: () => saveSettings(settings) },
      ...services.map((s) => ({ name: s.name, run: () => saveService(s) })),
      ...products.map((p) => ({ name: p.name, run: () => saveProduct(p) })),
    ];
    setSyncingAll(true);
    const failures: { name: string; err: unknown }[] = [];
    let cleaned = 0;
    try {
      const results = await Promise.allSettled(tasks.map((t) => t.run()));
      results.forEach((res, idx) => {
        if (res.status === 'rejected') {
          failures.push({ name: tasks[idx].name, err: res.reason });
        }
      });
      try {
        cleaned = await cleanupPublicCatalog(
          services.filter((s) => s.isPublished).map((s) => s.id),
          products.filter((p) => p.isPublished).map((p) => p.id)
        );
      } catch (err) {
        failures.push({ name: 'Dọn mục thừa trên Web', err });
      }
      const okCount = tasks.length - failures.length;
      if (failures.length === 0) {
        showToast(
          cleaned > 0
            ? `Đã đồng bộ ${okCount}/${tasks.length} mục và dọn ${cleaned} mục thừa trên Website`
            : `Đã đồng bộ ${okCount}/${tasks.length} mục lên Website`,
          'success'
        );
      } else {
        const names = failures
          .slice(0, 3)
          .map((f) => `"${f.name}"`)
          .join(', ');
        showToast(
          `Đã đồng bộ ${Math.max(0, okCount)}/${tasks.length} mục. ${failures.length} mục lỗi: ${names}${
            failures.length > 3 ? '...' : ''
          } — ${getFriendlyErrorMessage(failures[0].err)}`,
          'error'
        );
      }
    } finally {
      setSyncingAll(false);
    }
  };

  const toggleLocked = Boolean(togglingId) || syncingAll;

  return (
    <MobileShell
      title="Danh mục Website"
      subtitle="Quản lý Dịch vụ & Sản phẩm hiển thị công khai"
      rightAction={
        <Button
          size="sm"
          variant="outline"
          leftIcon={<ArrowLeft className="w-4 h-4" />}
          onClick={() => navigate('/settings')}
        >
          Cài đặt
        </Button>
      }
    >
      {/* Summary banner */}
      <Card className="space-y-3 bg-gradient-to-r from-spa-rose-soft/60 to-white">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-xl bg-spa-rose/15 text-spa-rose-deep flex items-center justify-center shrink-0">
              <Globe className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-spa-plum">Đồng bộ trực tiếp lên Website</p>
              <p className="text-xs text-spa-muted">
                Đang hiện: <strong>{publishedServicesCount}</strong> dịch vụ •{' '}
                <strong>{publishedProductsCount}</strong> sản phẩm
              </p>
            </div>
          </div>
          <Button
            size="sm"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={tab === 'services' ? openAddService : openAddProduct}
          >
            {tab === 'services' ? 'Thêm DV' : 'Thêm SP'}
          </Button>
        </div>
        <Button
          size="sm"
          variant="outline"
          block
          disabled={syncingAll || Boolean(togglingId)}
          leftIcon={
            <RefreshCw
              className={`w-4 h-4 text-spa-rose-deep ${syncingAll ? 'animate-spin' : ''}`}
            />
          }
          onClick={handleSyncAllToWebsite}
        >
          {syncingAll ? 'Đang đồng bộ lên Website...' : 'Đồng bộ lại toàn bộ lên Website'}
        </Button>
      </Card>

      {/* Tabs */}
      <Segmented<CatalogTab>
        ariaLabel="Chọn danh mục"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'services', label: `Dịch vụ (${services.length})` },
          { value: 'products', label: `Sản phẩm (${products.length})` },
        ]}
      />

      {/* SERVICES TAB */}
      {tab === 'services' && (
        <div className="space-y-2.5">
          {services.length === 0 ? (
            <EmptyState
              icon={<Sparkles className="w-6 h-6" />}
              title="Chưa có dịch vụ nào"
              description="Thêm dịch vụ để dùng khi mở gói và hiển thị lên website."
              action={
                <Button leftIcon={<Plus className="w-4 h-4" />} onClick={openAddService}>
                  Thêm dịch vụ
                </Button>
              }
            />
          ) : (
            services.map((s) => (
              <Card key={s.id} className="space-y-2">
                <div className="flex items-start gap-2.5">
                  {s.imageUrl && (
                    <img
                      src={s.imageUrl}
                      alt={s.name}
                      loading="lazy"
                      className="w-14 h-14 rounded-xl object-cover border border-spa-border shrink-0 bg-spa-cream"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="min-w-0 text-sm font-bold text-spa-plum leading-snug break-words">
                        {s.name}
                      </h3>
                      <Badge variant={s.isPublished ? 'success' : 'neutral'}>
                        {s.isPublished ? 'Hiện web' : 'Đang ẩn'}
                      </Badge>
                    </div>
                    <p className="text-xs text-spa-rose-deep font-semibold mt-0.5 break-words">
                      {formatVND(s.defaultPrice)} • {s.defaultSessions} buổi • Chu kỳ{' '}
                      {s.defaultCycleDays} ngày
                    </p>
                    <p className="text-xs text-spa-muted break-words">
                      {CATEGORY_LABELS[s.category] || s.category} • {s.durationMinutes || 60} phút
                      {s.displayPriority ? ` • Ưu tiên #${s.displayPriority}` : ''}
                      {s.publicOffers?.length ? ` • ${s.publicOffers.length} gói ưu đãi` : ''}
                    </p>
                    {s.publicDescription && (
                      <p className="text-xs text-spa-muted line-clamp-2 mt-1">
                        {s.publicDescription}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-spa-border/70">
                  <PublishSwitch
                    checked={Boolean(s.isPublished)}
                    busy={togglingId === s.id}
                    disabled={toggleLocked}
                    onToggle={() => toggleServicePublish(s)}
                  />
                  <div className="flex items-center gap-2">
                    <IconButton label={`Sửa dịch vụ ${s.name}`} onClick={() => openEditService(s)}>
                      <Edit3 className="w-4 h-4" />
                    </IconButton>
                    <IconButton
                      label={`Xóa dịch vụ ${s.name}`}
                      variant="danger"
                      disabled={Boolean(deletingId)}
                      onClick={() => handleDeleteService(s)}
                    >
                      {deletingId === s.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </IconButton>
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {/* PRODUCTS TAB */}
      {tab === 'products' && (
        <div className="space-y-2.5">
          {products.length === 0 ? (
            <EmptyState
              icon={<Package className="w-6 h-6" />}
              title="Chưa có sản phẩm nào"
              description="Thêm mỹ phẩm chăm sóc da để hiển thị trên website và chọn nhanh khi thu tiền."
              action={
                <Button leftIcon={<Plus className="w-4 h-4" />} onClick={openAddProduct}>
                  Thêm sản phẩm
                </Button>
              }
            />
          ) : (
            products.map((p) => (
              <Card key={p.id} className="space-y-2">
                <div className="flex items-start gap-2.5">
                  {p.imageUrl && (
                    <img
                      src={p.imageUrl}
                      alt={p.name}
                      loading="lazy"
                      className="w-14 h-14 rounded-xl object-cover border border-spa-border shrink-0 bg-spa-cream"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="min-w-0 text-sm font-bold text-spa-plum leading-snug break-words">
                        {p.name}
                      </h3>
                      <Badge variant={p.isPublished ? 'success' : 'neutral'}>
                        {p.isPublished ? 'Hiện web' : 'Đang ẩn'}
                      </Badge>
                    </div>
                    <p className="text-xs text-spa-rose-deep font-semibold mt-0.5 break-words">
                      {formatVND(p.price)}
                      {p.size ? ` • ${p.size}` : ''}
                    </p>
                    <p className="text-xs text-spa-muted break-words">
                      {p.category}
                      {p.displayPriority ? ` • Ưu tiên #${p.displayPriority}` : ''}
                    </p>
                    {p.description && (
                      <p className="text-xs text-spa-muted line-clamp-2 mt-1">{p.description}</p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-spa-border/70">
                  <PublishSwitch
                    checked={p.isPublished}
                    busy={togglingId === p.id}
                    disabled={toggleLocked}
                    onToggle={() => toggleProductPublish(p)}
                  />
                  <div className="flex items-center gap-2">
                    <IconButton label={`Sửa sản phẩm ${p.name}`} onClick={() => openEditProduct(p)}>
                      <Edit3 className="w-4 h-4" />
                    </IconButton>
                    <IconButton
                      label={`Xóa sản phẩm ${p.name}`}
                      variant="danger"
                      disabled={Boolean(deletingId)}
                      onClick={() => handleDeleteProduct(p)}
                    >
                      {deletingId === p.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </IconButton>
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {/* MODAL: ADD / EDIT SERVICE */}
      <Modal
        open={showServiceModal}
        onClose={() => setShowServiceModal(false)}
        busy={saving}
        confirmCloseMessage={
          !saving && (srvName.trim() || srvDesc.trim())
            ? 'Bạn có thay đổi dịch vụ chưa lưu. Đóng cửa sổ này?'
            : undefined
        }
        title={editingSrv ? 'Chỉnh sửa dịch vụ' : 'Thêm dịch vụ mới'}
        footer={
          <div className="space-y-2">
            <FormErrorBanner message={srvError} />
            <ModalActions>
              <Button
                variant="outline"
                onClick={() => setShowServiceModal(false)}
                disabled={saving}
              >
                Hủy
              </Button>
              <Button
                onClick={() => handleSaveService()}
                loading={saving}
                disabled={imageBusy}
              >
                {saving ? 'Đang lưu...' : imageBusy ? 'Đang nén ảnh...' : 'Lưu dịch vụ'}
              </Button>
            </ModalActions>
          </div>
        }
      >
        <form noValidate onSubmit={handleSaveService} className="space-y-4">
          <Field label="Tên dịch vụ" htmlFor={ids.srvName} required>
            <Input
              id={ids.srvName}
              value={srvName}
              onChange={(e) => setSrvName(e.target.value)}
              placeholder="VD: Chăm sóc da chuyên sâu Phục hồi"
            />
          </Field>

          <FieldRow>
            <Field label="Nhóm dịch vụ" htmlFor={ids.srvCat}>
              <Select
                id={ids.srvCat}
                value={srvCat}
                onChange={(e) => setSrvCat(e.target.value as ServiceCategory)}
              >
                {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Giá mặc định (VNĐ)" htmlFor={ids.srvPrice}>
              <MoneyInput
                id={ids.srvPrice}
                value={srvPrice}
                onValueChange={setSrvPrice}
                className="font-semibold"
              />
            </Field>
          </FieldRow>

          <FieldRow>
            <Field label="Số buổi" htmlFor={ids.srvSessions} required>
              <NumberInput id={ids.srvSessions} value={srvSessions} onValueChange={setSrvSessions} />
            </Field>
            <Field label="Chu kỳ (ngày)" htmlFor={ids.srvCycle} required>
              <NumberInput id={ids.srvCycle} value={srvCycle} onValueChange={setSrvCycle} />
            </Field>
          </FieldRow>

          <FieldRow>
            <Field label="Phút / buổi" htmlFor={ids.srvDuration} hint="Tối thiểu 15 phút">
              <NumberInput id={ids.srvDuration} value={srvDuration} onValueChange={setSrvDuration} />
            </Field>
            <Field label="Thứ tự ưu tiên" htmlFor={ids.srvPriority} hint="Số lớn lên đầu">
              <NumberInput
                id={ids.srvPriority}
                value={srvPriority}
                onValueChange={setSrvPriority}
                placeholder="0"
              />
            </Field>
          </FieldRow>

          <Field label="Mô tả hiển thị trên Website" htmlFor={ids.srvDesc}>
            <Textarea
              id={ids.srvDesc}
              rows={3}
              value={srvDesc}
              onChange={(e) => setSrvDesc(e.target.value)}
              placeholder="Công dụng, quy trình nổi bật..."
            />
          </Field>

          <Field
            label="Ảnh dịch vụ (URL hoặc tải ảnh)"
            htmlFor={ids.srvImage}
            action={
              <Button
                size="sm"
                variant="soft"
                loading={imageBusy}
                leftIcon={<Camera className="w-4 h-4" />}
                onClick={() => srvFileRef.current?.click()}
              >
                Tải ảnh
              </Button>
            }
          >
            <input
              ref={srvFileRef}
              type="file"
              accept="image/*"
              onChange={(e) => handleImagePick(e, setSrvImage)}
              className="hidden"
            />
            <Input
              id={ids.srvImage}
              value={srvImage.startsWith('data:') ? '(Ảnh đã tải lên)' : srvImage}
              readOnly={srvImage.startsWith('data:')}
              onChange={(e) => setSrvImage(e.target.value)}
              placeholder="https://... hoặc bấm Tải ảnh"
            />
            {srvImage && (
              <div className="relative">
                <img
                  src={srvImage}
                  alt="Xem trước"
                  className="w-full h-28 object-cover rounded-xl border border-spa-border bg-spa-cream"
                />
                <IconButton
                  label="Bỏ ảnh"
                  variant="danger"
                  className="absolute top-2 right-2"
                  onClick={() => setSrvImage('')}
                >
                  <X className="w-4 h-4" />
                </IconButton>
              </div>
            )}
          </Field>

          <OffersEditor
            rows={srvOffers}
            onChange={(rows) => {
              setSrvOffers(rows);
              if (offerInvalidLines.length) setOfferInvalidLines([]);
            }}
            invalidLines={offerInvalidLines}
            onPasteError={(msg) => {
              setSrvError(msg);
              if (msg) showToast(msg, 'error');
            }}
          />

          <CheckboxRow checked={srvPublished} onChange={setSrvPublished}>
            Hiển thị dịch vụ này lên Website
          </CheckboxRow>
        </form>
      </Modal>

      {/* MODAL: ADD / EDIT PRODUCT */}
      <Modal
        open={showProductModal}
        onClose={() => setShowProductModal(false)}
        busy={saving}
        confirmCloseMessage={
          !saving && (prodName.trim() || prodDesc.trim())
            ? 'Bạn có thay đổi sản phẩm chưa lưu. Đóng cửa sổ này?'
            : undefined
        }
        title={editingProd ? 'Chỉnh sửa sản phẩm' : 'Thêm sản phẩm mới'}
        footer={
          <div className="space-y-2">
            <FormErrorBanner message={prodError} />
            <ModalActions>
              <Button
                variant="outline"
                onClick={() => setShowProductModal(false)}
                disabled={saving}
              >
                Hủy
              </Button>
              <Button
                onClick={() => handleSaveProduct()}
                loading={saving}
                disabled={imageBusy}
              >
                {saving ? 'Đang lưu...' : imageBusy ? 'Đang nén ảnh...' : 'Lưu sản phẩm'}
              </Button>
            </ModalActions>
          </div>
        }
      >
        <form noValidate onSubmit={handleSaveProduct} className="space-y-4">
          <Field label="Tên sản phẩm" htmlFor={ids.prodName} required>
            <Input
              id={ids.prodName}
              value={prodName}
              onChange={(e) => setProdName(e.target.value)}
              placeholder="VD: Serum phục hồi B5 La Roche-Posay"
            />
          </Field>

          <FieldRow>
            <Field label="Danh mục" htmlFor={ids.prodCat}>
              <Select
                id={ids.prodCat}
                value={prodCat}
                onChange={(e) => setProdCat(e.target.value)}
              >
                {productCategoryOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Dung tích / Size" htmlFor={ids.prodSize}>
              <Input
                id={ids.prodSize}
                value={prodSize}
                onChange={(e) => setProdSize(e.target.value)}
                placeholder="VD: 30ml / 50g"
              />
            </Field>
          </FieldRow>

          <FieldRow>
            <Field label="Giá bán (VNĐ)" htmlFor={ids.prodPrice} required>
              <MoneyInput
                id={ids.prodPrice}
                value={prodPrice}
                onValueChange={setProdPrice}
                className="font-semibold"
              />
            </Field>
            <Field label="Thứ tự ưu tiên" htmlFor={ids.prodPriority} hint="Số lớn lên đầu">
              <NumberInput
                id={ids.prodPriority}
                value={prodPriority}
                onValueChange={setProdPriority}
                placeholder="0"
              />
            </Field>
          </FieldRow>

          <Field label="Mô tả sản phẩm trên Website" htmlFor={ids.prodDesc}>
            <Textarea
              id={ids.prodDesc}
              rows={3}
              value={prodDesc}
              onChange={(e) => setProdDesc(e.target.value)}
              placeholder="Thành phần chính, loại da phù hợp, hướng dẫn sử dụng..."
            />
          </Field>

          <Field
            label="Ảnh sản phẩm (URL hoặc tải ảnh)"
            htmlFor={ids.prodImage}
            action={
              <Button
                size="sm"
                variant="soft"
                loading={imageBusy}
                leftIcon={<Camera className="w-4 h-4" />}
                onClick={() => prodFileRef.current?.click()}
              >
                Tải ảnh
              </Button>
            }
          >
            <input
              ref={prodFileRef}
              type="file"
              accept="image/*"
              onChange={(e) => handleImagePick(e, setProdImage)}
              className="hidden"
            />
            <Input
              id={ids.prodImage}
              value={prodImage.startsWith('data:') ? '(Ảnh đã tải lên)' : prodImage}
              readOnly={prodImage.startsWith('data:')}
              onChange={(e) => setProdImage(e.target.value)}
              placeholder="https://... hoặc bấm Tải ảnh"
            />
            {prodImage && (
              <div className="relative">
                <img
                  src={prodImage}
                  alt="Xem trước"
                  className="w-full h-28 object-cover rounded-xl border border-spa-border bg-spa-cream"
                />
                <IconButton
                  label="Bỏ ảnh"
                  variant="danger"
                  className="absolute top-2 right-2"
                  onClick={() => setProdImage('')}
                >
                  <X className="w-4 h-4" />
                </IconButton>
              </div>
            )}
          </Field>

          <CheckboxRow checked={prodPublished} onChange={setProdPublished}>
            Hiển thị sản phẩm này lên Website
          </CheckboxRow>
        </form>
      </Modal>
    </MobileShell>
  );
}
