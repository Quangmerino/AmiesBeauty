import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Camera,
  Edit3,
  Globe,
  Package,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { FormErrorBanner } from '../components/ui/FormErrorBanner';
import { EmptyState } from '../components/ui/EmptyState';
import { useToast } from '../components/ui/Toast';
import { useApp } from '../store/AppContext';
import type { ServiceCategory, ServiceTemplate, SpaProduct } from '../types/models';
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

export function CatalogPage() {
  const {
    services,
    products,
    saveService,
    deleteService,
    saveProduct,
    deleteProduct,
  } = useApp();
  const { showToast } = useToast();
  const navigate = useNavigate();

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
  const [srvOffersText, setSrvOffersText] = useState('');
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
  const [togglingId, setTogglingId] = useState<string | null>(null);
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
    setSrvOffersText('');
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
    setSrvOffersText(
      (s.publicOffers || [])
        .map((o) => `${o.label || `${o.sessions} buổi`}, ${o.sessions}, ${o.price}`)
        .join('\n')
    );
    setSrvError('');
    setShowServiceModal(true);
  };

  const handleSaveService = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    setSrvError('');
    if (!srvName.trim()) {
      const msg = 'Vui lòng nhập tên dịch vụ.';
      setSrvError(msg);
      showToast(msg, 'error');
      return;
    }
    if (srvPrice < 0 || Number.isNaN(srvPrice)) {
      const msg = 'Giá dịch vụ không hợp lệ.';
      setSrvError(msg);
      showToast(msg, 'error');
      return;
    }
    if (srvSessions < 1 || srvCycle < 1) {
      const msg = 'Số buổi và chu kỳ phải lớn hơn hoặc bằng 1.';
      setSrvError(msg);
      showToast(msg, 'error');
      return;
    }

    setSaving(true);
    try {
      const parsedOffers = srvOffersText
        .split('\n')
        .map((line) => line.split(','))
        .filter((parts) => parts.length >= 3)
        .map(([label, sessions, price]) => ({
          label: label.trim(),
          sessions: Number(sessions),
          price: Number(price),
        }))
        .filter((o) => o.sessions > 0 && o.price >= 0);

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
        publicOffers: parsedOffers.length > 0 ? parsedOffers : undefined,
      });
      showToast(editingSrv ? 'Đã cập nhật dịch vụ thành công' : 'Đã thêm dịch vụ mới thành công');
      setShowServiceModal(false);
    } catch (err) {
      const msg = getFriendlyErrorMessage(err);
      setSrvError(msg);
      showToast(msg, 'error');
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

  const handleSaveProduct = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    setProdError('');
    if (!prodName.trim()) {
      const msg = 'Vui lòng nhập tên sản phẩm.';
      setProdError(msg);
      showToast(msg, 'error');
      return;
    }
    if (prodPrice < 0 || Number.isNaN(prodPrice)) {
      const msg = 'Giá sản phẩm không hợp lệ.';
      setProdError(msg);
      showToast(msg, 'error');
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
      showToast(editingProd ? 'Đã cập nhật sản phẩm thành công' : 'Đã thêm sản phẩm mới thành công');
      setShowProductModal(false);
    } catch (err) {
      const msg = getFriendlyErrorMessage(err);
      setProdError(msg);
      showToast(msg, 'error');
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
    try {
      const dataUrl = await compressImageFile(file, 800, 0.75);
      setter(dataUrl);
      showToast('Đã nén & gắn ảnh');
    } catch {
      showToast('Không thể đọc file ảnh', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const toggleServicePublish = async (s: ServiceTemplate) => {
    if (togglingId) return;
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
    if (togglingId) return;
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

  const handleSyncAllToWebsite = async () => {
    if (syncingAll) return;
    setSyncingAll(true);
    try {
      await Promise.all([
        ...services.map((s) => saveService(s)),
        ...products.map((p) => saveProduct(p)),
      ]);
      showToast(
        `Đã đồng bộ ${publishedServicesCount} dịch vụ & ${publishedProductsCount} sản phẩm lên Website`,
        'success'
      );
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSyncingAll(false);
    }
  };

  return (
    <MobileShell
      title="Danh mục Website"
      subtitle="Quản lý Dịch vụ & Sản phẩm hiển thị công khai"
      rightAction={
        <button
          type="button"
          onClick={() => navigate('/settings')}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-spa-border text-xs font-medium text-spa-plum"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Cài đặt</span>
        </button>
      }
    >
      {/* Summary banner */}
      <Card className="space-y-2.5 bg-gradient-to-r from-spa-rose-soft/60 to-white">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-spa-rose/15 text-spa-rose-deep flex items-center justify-center shrink-0">
              <Globe className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-spa-plum">
                Đồng bộ trực tiếp lên Website
              </p>
              <p className="text-[11px] text-spa-muted">
                Đang hiện: <strong>{publishedServicesCount}</strong> dịch vụ •{' '}
                <strong>{publishedProductsCount}</strong> sản phẩm
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={tab === 'services' ? openAddService : openAddProduct}
            className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-gradient-to-r from-spa-rose to-spa-rose-deep text-white text-xs font-semibold shadow-soft"
          >
            <Plus className="w-4 h-4" />
            <span>{tab === 'services' ? 'Thêm DV' : 'Thêm SP'}</span>
          </button>
        </div>
        <button
          type="button"
          onClick={handleSyncAllToWebsite}
          disabled={syncingAll}
          className="w-full py-1.5 rounded-xl bg-white/90 border border-spa-border text-spa-plum text-[11px] font-semibold flex items-center justify-center gap-1.5 disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-spa-rose-deep ${syncingAll ? 'animate-spin' : ''}`} />
          <span>{syncingAll ? 'Đang đồng bộ lên Website...' : 'Đồng bộ lại toàn bộ lên Website'}</span>
        </button>
      </Card>

      {/* Tabs */}
      <div className="grid grid-cols-2 gap-1.5 p-1 bg-white border border-spa-border rounded-2xl">
        <button
          type="button"
          onClick={() => setTab('services')}
          className={`py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
            tab === 'services'
              ? 'bg-spa-rose text-white shadow-sm'
              : 'text-spa-muted hover:text-spa-plum'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Dịch vụ ({services.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('products')}
          className={`py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
            tab === 'products'
              ? 'bg-spa-rose text-white shadow-sm'
              : 'text-spa-muted hover:text-spa-plum'
          }`}
        >
          <Package className="w-3.5 h-3.5" />
          <span>Sản phẩm ({products.length})</span>
        </button>
      </div>

      {/* SERVICES TAB */}
      {tab === 'services' && (
        <div className="space-y-2.5">
          {services.length === 0 ? (
            <EmptyState
              icon={<Sparkles className="w-6 h-6" />}
              title="Chưa có dịch vụ nào"
              description="Thêm dịch vụ để dùng khi mở gói và hiển thị lên website."
              action={
                <button
                  type="button"
                  onClick={openAddService}
                  className="px-4 py-2 rounded-xl bg-spa-rose text-white text-xs font-semibold"
                >
                  + Thêm dịch vụ
                </button>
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
                      className="w-14 h-14 rounded-xl object-cover border border-spa-border shrink-0 bg-spa-cream"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-spa-plum leading-snug break-words">
                        {s.name}
                      </h3>
                      <Badge variant={s.isPublished ? 'success' : 'neutral'}>
                        {s.isPublished ? 'Hiện web' : 'Đang ẩn'}
                      </Badge>
                    </div>
                    <p className="text-xs text-spa-rose-deep font-semibold mt-0.5">
                      {formatVND(s.defaultPrice)} • {s.defaultSessions} buổi • Chu kỳ{' '}
                      {s.defaultCycleDays} ngày
                    </p>
                    <p className="text-[11px] text-spa-muted">
                      {CATEGORY_LABELS[s.category]} • {s.durationMinutes || 60} phút
                      {s.displayPriority ? ` • Ưu tiên #${s.displayPriority}` : ''}
                    </p>
                    {s.publicDescription && (
                      <p className="text-[11px] text-spa-muted line-clamp-2 mt-1">
                        {s.publicDescription}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-spa-border/70">
                  <button
                    type="button"
                    disabled={togglingId === s.id}
                    onClick={() => toggleServicePublish(s)}
                    className="inline-flex items-center gap-2 py-1 text-xs font-semibold text-spa-plum disabled:opacity-60"
                  >
                    <span
                      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                        s.isPublished ? 'bg-emerald-500' : 'bg-stone-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                          s.isPublished ? 'translate-x-4' : 'translate-x-0.5'
                        }`}
                      />
                    </span>
                    <span className="whitespace-nowrap">
                      {togglingId === s.id
                        ? 'Đang cập nhật...'
                        : s.isPublished
                          ? 'Đang hiện trên Web'
                          : 'Bật hiện lên Web'}
                    </span>
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditService(s)}
                      className="p-1.5 rounded-lg bg-spa-cream border border-spa-border text-spa-plum"
                      aria-label="Sửa dịch vụ"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm(`Xóa dịch vụ "${s.name}"?`)) return;
                        await deleteService(s.id);
                        showToast('Đã xóa dịch vụ', 'info');
                      }}
                      className="p-1.5 rounded-lg bg-red-50 border border-red-200 text-red-600"
                      aria-label="Xóa dịch vụ"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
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
                <button
                  type="button"
                  onClick={openAddProduct}
                  className="px-4 py-2 rounded-xl bg-spa-rose text-white text-xs font-semibold"
                >
                  + Thêm sản phẩm
                </button>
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
                      className="w-14 h-14 rounded-xl object-cover border border-spa-border shrink-0 bg-spa-cream"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-spa-plum leading-snug break-words">
                        {p.name}
                      </h3>
                      <Badge variant={p.isPublished ? 'success' : 'neutral'}>
                        {p.isPublished ? 'Hiện web' : 'Đang ẩn'}
                      </Badge>
                    </div>
                    <p className="text-xs text-spa-rose-deep font-semibold mt-0.5">
                      {formatVND(p.price)}
                      {p.size ? ` • ${p.size}` : ''}
                    </p>
                    <p className="text-[11px] text-spa-muted">
                      {p.category}
                      {p.displayPriority ? ` • Ưu tiên #${p.displayPriority}` : ''}
                    </p>
                    {p.description && (
                      <p className="text-[11px] text-spa-muted line-clamp-2 mt-1">
                        {p.description}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-spa-border/70">
                  <button
                    type="button"
                    disabled={togglingId === p.id}
                    onClick={() => toggleProductPublish(p)}
                    className="inline-flex items-center gap-2 py-1 text-xs font-semibold text-spa-plum disabled:opacity-60"
                  >
                    <span
                      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                        p.isPublished ? 'bg-emerald-500' : 'bg-stone-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                          p.isPublished ? 'translate-x-4' : 'translate-x-0.5'
                        }`}
                      />
                    </span>
                    <span className="whitespace-nowrap">
                      {togglingId === p.id
                        ? 'Đang cập nhật...'
                        : p.isPublished
                          ? 'Đang hiện trên Web'
                          : 'Bật hiện lên Web'}
                    </span>
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditProduct(p)}
                      className="p-1.5 rounded-lg bg-spa-cream border border-spa-border text-spa-plum"
                      aria-label="Sửa sản phẩm"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm(`Xóa sản phẩm "${p.name}"?`)) return;
                        await deleteProduct(p.id);
                        showToast('Đã xóa sản phẩm', 'info');
                      }}
                      className="p-1.5 rounded-lg bg-red-50 border border-red-200 text-red-600"
                      aria-label="Xóa sản phẩm"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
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
        title={editingSrv ? 'Chỉnh sửa dịch vụ' : 'Thêm dịch vụ mới'}
        footer={
          <div className="space-y-2">
            <FormErrorBanner message={srvError} />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowServiceModal(false)}
                className="flex-1 py-2.5 rounded-xl border border-spa-border text-sm font-medium text-spa-muted"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => handleSaveService()}
                disabled={saving}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-spa-rose to-spa-rose-deep text-white text-sm font-semibold shadow-soft disabled:opacity-60"
              >
                {saving ? 'Đang lưu...' : 'Lưu dịch vụ'}
              </button>
            </div>
          </div>
        }
      >
        <form noValidate onSubmit={handleSaveService} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Tên dịch vụ <span className="text-red-500">*</span>
            </label>
            <input
              required
              value={srvName}
              onChange={(e) => setSrvName(e.target.value)}
              placeholder="VD: Chăm sóc da chuyên sâu Phục hồi"
              className="w-full px-3 py-2 rounded-xl border border-spa-border text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-spa-plum mb-1">
                Nhóm dịch vụ
              </label>
              <select
                value={srvCat}
                onChange={(e) => setSrvCat(e.target.value as ServiceCategory)}
                className="w-full px-2.5 py-2 rounded-xl border border-spa-border bg-white text-xs"
              >
                {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-spa-plum mb-1">
                Giá mặc định (VNĐ)
              </label>
              <input
                type="number"
                min={0}
                step={50000}
                value={srvPrice}
                onChange={(e) => setSrvPrice(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-spa-border text-xs font-semibold"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-spa-muted mb-1">
                Số buổi
              </label>
              <input
                type="number"
                min={1}
                value={srvSessions}
                onChange={(e) => setSrvSessions(Number(e.target.value))}
                className="w-full px-2.5 py-2 rounded-xl border border-spa-border text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-spa-muted mb-1">
                Chu kỳ (ngày)
              </label>
              <input
                type="number"
                min={1}
                value={srvCycle}
                onChange={(e) => setSrvCycle(Number(e.target.value))}
                className="w-full px-2.5 py-2 rounded-xl border border-spa-border text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-spa-muted mb-1">
                Phút / buổi
              </label>
              <input
                type="number"
                min={15}
                step={15}
                value={srvDuration}
                onChange={(e) => setSrvDuration(Number(e.target.value))}
                className="w-full px-2.5 py-2 rounded-xl border border-spa-border text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Mô tả hiển thị trên Website
            </label>
            <textarea
              rows={2}
              value={srvDesc}
              onChange={(e) => setSrvDesc(e.target.value)}
              placeholder="Công dụng, quy trình nổi bật..."
              className="w-full px-3 py-2 rounded-xl border border-spa-border text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-spa-plum">
                Ảnh dịch vụ (URL hoặc tải ảnh)
              </label>
              <button
                type="button"
                onClick={() => srvFileRef.current?.click()}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-spa-rose-soft text-spa-rose-deep text-[11px] font-semibold"
              >
                <Camera className="w-3 h-3" />
                <span>Tải ảnh</span>
              </button>
              <input
                ref={srvFileRef}
                type="file"
                accept="image/*"
                onChange={(e) => handleImagePick(e, setSrvImage)}
                className="hidden"
              />
            </div>
            <input
              value={srvImage}
              onChange={(e) => setSrvImage(e.target.value)}
              placeholder="https://... hoặc bấm Tải ảnh"
              className="w-full px-3 py-2 rounded-xl border border-spa-border text-xs"
            />
            {srvImage && (
              <img
                src={srvImage}
                alt="Xem trước"
                className="w-full h-28 object-cover rounded-xl border border-spa-border bg-spa-cream"
              />
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Bảng gói ưu đãi trên Web (mỗi dòng: Tên gói, Số buổi, Giá)
            </label>
            <textarea
              rows={2}
              value={srvOffersText}
              onChange={(e) => setSrvOffersText(e.target.value)}
              placeholder={'VD:\nLẻ 1 buổi, 1, 450000\nGói 6 buổi, 6, 2400000'}
              className="w-full px-3 py-2 rounded-xl border border-spa-border text-xs font-mono"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5 items-center">
            <div>
              <label className="block text-[11px] font-semibold text-spa-muted mb-1">
                Thứ tự ưu tiên (số lớn lên đầu)
              </label>
              <input
                type="number"
                value={srvPriority}
                onChange={(e) => setSrvPriority(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-spa-border text-xs"
              />
            </div>
            <label className="flex items-center gap-2 pt-4 text-xs font-semibold text-spa-plum cursor-pointer">
              <input
                type="checkbox"
                checked={srvPublished}
                onChange={(e) => setSrvPublished(e.target.checked)}
                className="w-4 h-4 accent-spa-rose"
              />
              <span>Hiển thị lên Website</span>
            </label>
          </div>
        </form>
      </Modal>

      {/* MODAL: ADD / EDIT PRODUCT */}
      <Modal
        open={showProductModal}
        onClose={() => setShowProductModal(false)}
        title={editingProd ? 'Chỉnh sửa sản phẩm' : 'Thêm sản phẩm mới'}
        footer={
          <div className="space-y-2">
            <FormErrorBanner message={prodError} />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowProductModal(false)}
                className="flex-1 py-2.5 rounded-xl border border-spa-border text-sm font-medium text-spa-muted"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => handleSaveProduct()}
                disabled={saving}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-spa-rose to-spa-rose-deep text-white text-sm font-semibold shadow-soft disabled:opacity-60"
              >
                {saving ? 'Đang lưu...' : 'Lưu sản phẩm'}
              </button>
            </div>
          </div>
        }
      >
        <form noValidate onSubmit={handleSaveProduct} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Tên sản phẩm <span className="text-red-500">*</span>
            </label>
            <input
              required
              value={prodName}
              onChange={(e) => setProdName(e.target.value)}
              placeholder="VD: Serum phục hồi B5 La Roche-Posay"
              className="w-full px-3 py-2 rounded-xl border border-spa-border text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-spa-plum mb-1">
                Danh mục
              </label>
              <select
                value={prodCat}
                onChange={(e) => setProdCat(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-spa-border bg-white text-xs"
              >
                {PRODUCT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-spa-plum mb-1">
                Dung tích / Size
              </label>
              <input
                value={prodSize}
                onChange={(e) => setProdSize(e.target.value)}
                placeholder="VD: 30ml / 50g"
                className="w-full px-3 py-2 rounded-xl border border-spa-border text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-spa-plum mb-1">
                Giá bán (VNĐ) <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                required
                min={0}
                step={10000}
                value={prodPrice}
                onChange={(e) => setProdPrice(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-spa-border text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-spa-plum mb-1">
                Thứ tự ưu tiên
              </label>
              <input
                type="number"
                value={prodPriority}
                onChange={(e) => setProdPriority(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-spa-border text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Mô tả sản phẩm trên Website
            </label>
            <textarea
              rows={2}
              value={prodDesc}
              onChange={(e) => setProdDesc(e.target.value)}
              placeholder="Thành phần chính, loại da phù hợp, hướng dẫn sử dụng..."
              className="w-full px-3 py-2 rounded-xl border border-spa-border text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-spa-plum">
                Ảnh sản phẩm (URL hoặc tải ảnh)
              </label>
              <button
                type="button"
                onClick={() => prodFileRef.current?.click()}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-spa-rose-soft text-spa-rose-deep text-[11px] font-semibold"
              >
                <Camera className="w-3 h-3" />
                <span>Tải ảnh</span>
              </button>
              <input
                ref={prodFileRef}
                type="file"
                accept="image/*"
                onChange={(e) => handleImagePick(e, setProdImage)}
                className="hidden"
              />
            </div>
            <input
              value={prodImage}
              onChange={(e) => setProdImage(e.target.value)}
              placeholder="https://... hoặc bấm Tải ảnh"
              className="w-full px-3 py-2 rounded-xl border border-spa-border text-xs"
            />
            {prodImage && (
              <img
                src={prodImage}
                alt="Xem trước"
                className="w-full h-28 object-cover rounded-xl border border-spa-border bg-spa-cream"
              />
            )}
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-spa-plum cursor-pointer">
            <input
              type="checkbox"
              checked={prodPublished}
              onChange={(e) => setProdPublished(e.target.checked)}
              className="w-4 h-4 accent-spa-rose"
            />
            <span>Hiển thị sản phẩm này lên Website</span>
          </label>
        </form>
      </Modal>
    </MobileShell>
  );
}
