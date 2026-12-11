import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Download,
  Upload,
  Plus,
  Trash2,
  LogOut,
  Database,
  Clock,
  Sparkles,
  Edit3,
  Users,
  Newspaper,
  ChevronRight,
  X,
} from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { useToast } from '../components/ui/Toast';
import { useApp } from '../store/AppContext';
import type {
  ExportDataPayload,
  ServiceCategory,
  ServiceTemplate,
  Technician,
  SpaProduct,
} from '../types/models';
import { CATEGORY_LABELS, formatVND, generateId } from '../utils/format';

export function SettingsPage() {
  const {
    repoMode,
    settings,
    services,
    products,
    saveSettings,
    saveService,
    deleteService,
    saveProduct,
    deleteProduct,
    exportData,
    importData,
    logout,
  } = useApp();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [spaName, setSpaName] = useState(settings.spaName);
  const [spaPhone, setSpaPhone] = useState(settings.spaPhone);
  const [spaZaloPhone, setSpaZaloPhone] = useState(settings.spaZaloPhone);
  const [spaAddress, setSpaAddress] = useState(settings.spaAddress || '');
  const [slotsText, setSlotsText] = useState(settings.defaultTimeSlots.join(', '));
  const [defaultCap, setDefaultCap] = useState(settings.defaultSlotCapacity);
  const [holdPending, setHoldPending] = useState(settings.holdSlotOnPending);

  // Sync local form whenever settings change (e.g., after JSON import or cloud load)
  useEffect(() => {
    setSpaName(settings.spaName);
    setSpaPhone(settings.spaPhone);
    setSpaZaloPhone(settings.spaZaloPhone);
    setSpaAddress(settings.spaAddress || '');
    setSlotsText(settings.defaultTimeSlots.join(', '));
    setDefaultCap(settings.defaultSlotCapacity);
    setHoldPending(settings.holdSlotOnPending);
  }, [settings]);

  // Service form (add or edit)
  const [editingSrvId, setEditingSrvId] = useState<string | null>(null);
  const [newSrvName, setNewSrvName] = useState('');
  const [newSrvCat, setNewSrvCat] = useState<ServiceCategory>('skincare');
  const [newSrvCycle, setNewSrvCycle] = useState(14);
  const [newSrvSessions, setNewSrvSessions] = useState(6);
  const [newSrvPrice, setNewSrvPrice] = useState(2000000);
  const [srvDescription, setSrvDescription] = useState('');
  const [srvImage, setSrvImage] = useState('');
  const [srvPriority, setSrvPriority] = useState(0);
  const [srvPublished, setSrvPublished] = useState(false);
  const [srvOffers, setSrvOffers] = useState('');
  const [productName, setProductName] = useState('');
  const [productCategory, setProductCategory] = useState('Chăm sóc da');
  const [productDescription, setProductDescription] = useState('');
  const [productPrice, setProductPrice] = useState(0);
  const [productSize, setProductSize] = useState('');
  const [productImage, setProductImage] = useState('');
  const [productPriority, setProductPriority] = useState(0);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productPublished, setProductPublished] = useState(true);

  // Technician form
  const [techName, setTechName] = useState('');
  const [techRole, setTechRole] = useState('KTV Chăm sóc da');
  const [techCommission, setTechCommission] = useState(50000);

  const technicians = settings.technicians || [];

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    const parsedSlots = slotsText
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^\d{2}:\d{2}$/.test(s));

    await saveSettings({
      ...settings,
      spaName: spaName.trim() || 'Amies Spa & Beauty',
      spaPhone: spaPhone.trim(),
      spaZaloPhone: spaZaloPhone.trim() || spaPhone.trim(),
      spaAddress: spaAddress.trim() || undefined,
      defaultTimeSlots:
        parsedSlots.length > 0 ? parsedSlots : settings.defaultTimeSlots,
      defaultSlotCapacity: Math.max(1, defaultCap),
      holdSlotOnPending: holdPending,
    });
    showToast('Đã lưu cài đặt Spa');
  };

  const resetServiceForm = () => {
    setEditingSrvId(null);
    setNewSrvName('');
    setNewSrvCat('skincare');
    setNewSrvCycle(14);
    setNewSrvSessions(6);
    setNewSrvPrice(2000000);
    setSrvDescription(''); setSrvImage(''); setSrvPriority(0); setSrvPublished(false); setSrvOffers('');
  };

  const handleStartEditService = (s: ServiceTemplate) => {
    setEditingSrvId(s.id);
    setNewSrvName(s.name);
    setNewSrvCat(s.category);
    setNewSrvCycle(s.defaultCycleDays);
    setNewSrvSessions(s.defaultSessions);
    setNewSrvPrice(s.defaultPrice);
    setSrvDescription(s.publicDescription || ''); setSrvImage(s.imageUrl || ''); setSrvPriority(s.displayPriority || 0); setSrvPublished(!!s.isPublished);
    setSrvOffers((s.publicOffers || []).map(o => `${o.label || o.sessions},${o.sessions},${o.price}`).join('\n'));
  };

  const handleSaveServiceForm = async (e: FormEvent) => {
    e.preventDefault();
    if (!newSrvName.trim()) return;
    await saveService({
      id: editingSrvId || generateId('srv'),
      name: newSrvName.trim(),
      category: newSrvCat,
      defaultCycleDays: Math.max(1, newSrvCycle),
      defaultSessions: Math.max(1, newSrvSessions),
      defaultPrice: Math.max(0, newSrvPrice),
      durationMinutes: 60,
      publicDescription: srvDescription.trim() || undefined,
      imageUrl: srvImage.trim() || undefined,
      displayPriority: srvPriority,
      isPublished: srvPublished,
      publicOffers: srvOffers.split('\n').map(line => line.split(',')).filter(parts => parts.length >= 3).map(([label,sessions,price]) => ({ label: label.trim(), sessions: Number(sessions), price: Number(price) })).filter(o => o.sessions > 0 && o.price >= 0),
    });
    showToast(editingSrvId ? 'Đã cập nhật dịch vụ' : 'Đã thêm dịch vụ mới');
    resetServiceForm();
  };

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault(); if (!productName.trim()) return;
    const value: SpaProduct = { id: editingProductId || generateId('prod'), name: productName.trim(), category: productCategory.trim() || 'Mỹ phẩm', description: productDescription.trim(), price: Math.max(0, productPrice), size: productSize.trim() || undefined, imageUrl: productImage.trim() || undefined, displayPriority: productPriority, isPublished: productPublished, updatedAt: new Date().toISOString() };
    await saveProduct(value); setProductName(''); setProductDescription(''); setProductPrice(0); setProductSize(''); setProductImage(''); setProductPriority(0); setProductPublished(true); setEditingProductId(null); showToast(editingProductId ? 'Đã cập nhật sản phẩm' : 'Đã lưu sản phẩm');
  };

  const editProduct = (p: SpaProduct) => { setEditingProductId(p.id); setProductName(p.name); setProductCategory(p.category); setProductDescription(p.description); setProductPrice(p.price); setProductSize(p.size || ''); setProductImage(p.imageUrl || ''); setProductPriority(p.displayPriority); setProductPublished(p.isPublished); };

  const handleAddTechnician = async (e: FormEvent) => {
    e.preventDefault();
    if (!techName.trim()) return;
    const nextTech: Technician = {
      id: generateId('tech'),
      name: techName.trim(),
      role: techRole.trim() || undefined,
      commissionPerSession: Math.max(0, techCommission),
      active: true,
    };
    await saveSettings({
      ...settings,
      technicians: [...technicians, nextTech],
    });
    setTechName('');
    showToast(`Đã thêm KTV ${nextTech.name}`);
  };

  const handleToggleTechnician = async (id: string) => {
    const next = technicians.map((t) =>
      t.id === id ? { ...t, active: !t.active } : t
    );
    await saveSettings({ ...settings, technicians: next });
  };

  const handleDeleteTechnician = async (id: string) => {
    const next = technicians.filter((t) => t.id !== id);
    await saveSettings({ ...settings, technicians: next });
    showToast('Đã xóa KTV', 'info');
  };

  const handleExport = async () => {
    const data = await exportData();
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `amies-spa-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Đã tải xuống file sao lưu .json');
  };

  const handleImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as ExportDataPayload;
      if (!parsed || !parsed.settings || !Array.isArray(parsed.customers)) {
        throw new Error('Invalid backup format');
      }
      await importData(parsed);
      showToast('Khôi phục dữ liệu thành công');
    } catch {
      showToast('File sao lưu không hợp lệ', 'error');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <MobileShell title="Cài đặt Spa" subtitle={settings.spaName}>
      {/* Quick Shortcut to Industry News */}
      <Card
        onClick={() => navigate('/news')}
        className="flex items-center justify-between gap-3 bg-gradient-to-r from-spa-rose-soft/60 to-white"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-spa-rose/15 text-spa-rose-deep flex items-center justify-center shrink-0">
            <Newspaper className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-spa-plum">Tin tức chuyên ngành</p>
            <p className="text-[11px] text-spa-muted truncate">
              Kiến thức da liễu, xu hướng Nail & Mi mới nhất
            </p>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-spa-muted shrink-0" />
      </Card>

      {/* Technicians (KTV) Management */}
      <Card className="space-y-3">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-spa-rose" />
          <h2 className="text-sm font-bold text-spa-plum">
            Đội ngũ Kỹ thuật viên ({technicians.length})
          </h2>
        </div>

        {technicians.length > 0 && (
          <div className="space-y-2">
            {technicians.map((t) => (
              <div
                key={t.id}
                className="p-2.5 rounded-xl bg-spa-cream border border-spa-border flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="font-semibold text-spa-plum truncate">{t.name}</p>
                    <Badge variant={t.active ? 'success' : 'neutral'}>
                      {t.active ? 'Đang làm' : 'Tạm nghỉ'}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-spa-muted">
                    {t.role || 'Kỹ thuật viên'}
                    {t.commissionPerSession
                      ? ` • Tour: ${formatVND(t.commissionPerSession)}/buổi`
                      : ''}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleTechnician(t.id)}
                    className="px-2 py-1 rounded-lg bg-white border border-spa-border text-[11px] font-medium text-spa-plum"
                  >
                    {t.active ? 'Ẩn' : 'Bật'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteTechnician(t.id)}
                    className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg"
                    aria-label="Xóa KTV"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <form
          onSubmit={handleAddTechnician}
          className="p-3 rounded-xl bg-spa-rose-soft/50 border border-spa-border space-y-2"
        >
          <p className="text-xs font-bold text-spa-plum">Thêm Kỹ thuật viên mới</p>
          <div className="grid grid-cols-2 gap-2">
            <input
              value={techName}
              onChange={(e) => setTechName(e.target.value)}
              placeholder="Tên KTV (VD: KTV Lan)"
              className="px-3 py-2 rounded-xl border border-spa-border bg-white text-xs"
            />
            <input
              value={techRole}
              onChange={(e) => setTechRole(e.target.value)}
              placeholder="Chuyên môn..."
              className="px-3 py-2 rounded-xl border border-spa-border bg-white text-xs"
            />
          </div>
          <textarea value={srvDescription} onChange={(e) => setSrvDescription(e.target.value)} placeholder="Mô tả hiển thị trên website" rows={2} className="w-full px-3 py-2 rounded-xl border border-spa-border bg-white text-xs" />
          <input value={srvImage} onChange={(e) => setSrvImage(e.target.value)} placeholder="URL ảnh dịch vụ" className="w-full px-3 py-2 rounded-xl border border-spa-border bg-white text-xs" />
          <div className="grid grid-cols-2 gap-2 items-center"><label className="text-xs flex items-center gap-2"><input type="checkbox" checked={srvPublished} onChange={e=>setSrvPublished(e.target.checked)} className="accent-spa-rose"/> Hiển thị website</label><input type="number" value={srvPriority} onChange={e=>setSrvPriority(Number(e.target.value))} placeholder="Ưu tiên" className="px-3 py-2 rounded-xl border border-spa-border bg-white text-xs"/></div>
          <textarea value={srvOffers} onChange={e=>setSrvOffers(e.target.value)} placeholder={'Các gói giá, mỗi dòng: Tên gói,số buổi,giá\nVí dụ: Gói 5 buổi,5,2500000'} rows={3} className="w-full px-3 py-2 rounded-xl border border-spa-border bg-white text-xs" />
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={0}
              step={10000}
              value={techCommission}
              onChange={(e) => setTechCommission(Number(e.target.value))}
              placeholder="Tiền tour / buổi (VNĐ)"
              className="flex-1 px-3 py-2 rounded-xl border border-spa-border bg-white text-xs"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-xl bg-spa-rose text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Thêm KTV</span>
            </button>
          </div>
        </form>
      </Card>

      {/* Spa & Slot Settings */}
      <Card>
        <form onSubmit={handleSaveSettings} className="space-y-3">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-spa-rose" />
            <h2 className="text-sm font-bold text-spa-plum">
              Thông tin Spa & Ca làm việc
            </h2>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-spa-muted mb-1">
              Tên Spa
            </label>
            <input
              value={spaName}
              onChange={(e) => setSpaName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-spa-border text-xs"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-spa-muted mb-1">
                SĐT Hotline
              </label>
              <input
                value={spaPhone}
                onChange={(e) => setSpaPhone(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-spa-border text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-spa-muted mb-1">
                SĐT Zalo Spa
              </label>
              <input
                value={spaZaloPhone}
                onChange={(e) => setSpaZaloPhone(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-spa-border text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-spa-muted mb-1">
              Địa chỉ Spa
            </label>
            <input
              value={spaAddress}
              onChange={(e) => setSpaAddress(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-spa-border text-xs"
            />
          </div>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-spa-rose to-spa-rose-deep text-white text-xs font-semibold shadow-soft"
          >
            Lưu cấu hình
          </button>
        </form>
      </Card>

      {/* Service Templates */}
      <Card className="space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-spa-rose" />
          <h2 className="text-sm font-bold text-spa-plum">
            Danh mục dịch vụ ({services.length})
          </h2>
        </div>

        <div className="space-y-2">
          {services.map((s) => (
            <div
              key={s.id}
              className="p-2.5 rounded-xl bg-spa-cream border border-spa-border flex items-center justify-between gap-2 text-xs"
            >
              <div className="min-w-0">
                <p className="font-semibold text-spa-plum truncate">{s.name}</p>
                <p className="text-[11px] text-spa-muted">
                  {CATEGORY_LABELS[s.category]} • {s.defaultSessions} buổi • Chu kỳ{' '}
                  {s.defaultCycleDays} ngày • {formatVND(s.defaultPrice)}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => handleStartEditService(s)}
                  className="p-1.5 text-spa-plum hover:bg-white rounded-lg"
                  aria-label="Sửa dịch vụ"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteService(s.id);
                    if (editingSrvId === s.id) resetServiceForm();
                    showToast('Đã xóa dịch vụ', 'info');
                  }}
                  className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg"
                  aria-label="Xóa dịch vụ"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <form
          onSubmit={handleSaveServiceForm}
          className="p-3 rounded-xl bg-spa-rose-soft/50 border border-spa-border space-y-2"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-spa-plum">
              {editingSrvId ? 'Chỉnh sửa dịch vụ mẫu' : 'Thêm dịch vụ mẫu mới'}
            </p>
            {editingSrvId && (
              <button
                type="button"
                onClick={resetServiceForm}
                className="text-[11px] text-spa-muted inline-flex items-center gap-0.5"
              >
                <X className="w-3 h-3" />
                <span>Hủy sửa</span>
              </button>
            )}
          </div>
          <input
            value={newSrvName}
            onChange={(e) => setNewSrvName(e.target.value)}
            placeholder="Tên dịch vụ..."
            className="w-full px-3 py-2 rounded-xl border border-spa-border bg-white text-xs"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={newSrvCat}
              onChange={(e) => setNewSrvCat(e.target.value as ServiceCategory)}
              className="px-2.5 py-2 rounded-xl border border-spa-border bg-white text-xs"
            >
              {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={0}
              step={50000}
              value={newSrvPrice}
              onChange={(e) => setNewSrvPrice(Number(e.target.value))}
              placeholder="Giá (VNĐ)"
              className="px-2.5 py-2 rounded-xl border border-spa-border bg-white text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={1}
              value={newSrvSessions}
              onChange={(e) => setNewSrvSessions(Number(e.target.value))}
              placeholder="Số buổi"
              className="px-2.5 py-2 rounded-xl border border-spa-border bg-white text-xs"
            />
            <input
              type="number"
              min={1}
              value={newSrvCycle}
              onChange={(e) => setNewSrvCycle(Number(e.target.value))}
              placeholder="Chu kỳ (ngày)"
              className="px-2.5 py-2 rounded-xl border border-spa-border bg-white text-xs"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2 rounded-xl bg-spa-rose text-white text-xs font-semibold flex items-center justify-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{editingSrvId ? 'Lưu cập nhật dịch vụ' : 'Thêm vào danh mục'}</span>
          </button>
        </form>
      </Card>

      <Card className="space-y-3">
        <div className="flex items-center gap-2"><Sparkles className="w-4 h-4 text-spa-rose"/><h2 className="text-sm font-bold text-spa-plum">Sản phẩm trên website ({products.length})</h2></div>
        <p className="text-[11px] text-spa-muted">Dùng URL ảnh công khai (không tải ảnh cá nhân lên cơ sở dữ liệu).</p>
        {products.map(p=><div key={p.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-spa-cream border border-spa-border text-xs"><div className="min-w-0"><b className="block truncate">{p.name}</b><span className="text-spa-muted">{p.category} · {formatVND(p.price)} · {p.isPublished?'Đang hiện':'Đã ẩn'}</span></div><div className="flex"><button type="button" onClick={()=>editProduct(p)} className="p-2 text-spa-plum" aria-label="Sửa sản phẩm"><Edit3 className="w-4 h-4"/></button><button type="button" onClick={async()=>{await deleteProduct(p.id);showToast('Đã xóa sản phẩm','info');}} className="p-2 text-red-500" aria-label="Xóa sản phẩm"><Trash2 className="w-4 h-4"/></button></div></div>)}
        <form onSubmit={handleSaveProduct} className="space-y-2 p-3 rounded-xl bg-spa-rose-soft/50 border border-spa-border">
          <input required value={productName} onChange={e=>setProductName(e.target.value)} placeholder="Tên sản phẩm" className="w-full px-3 py-2 rounded-xl border border-spa-border bg-white text-xs"/>
          <div className="grid grid-cols-2 gap-2"><input value={productCategory} onChange={e=>setProductCategory(e.target.value)} placeholder="Danh mục" className="px-3 py-2 rounded-xl border border-spa-border bg-white text-xs"/><input value={productSize} onChange={e=>setProductSize(e.target.value)} placeholder="Dung tích / quy cách" className="px-3 py-2 rounded-xl border border-spa-border bg-white text-xs"/></div>
          <input type="number" min={0} required value={productPrice} onChange={e=>setProductPrice(Number(e.target.value))} placeholder="Giá bán" className="w-full px-3 py-2 rounded-xl border border-spa-border bg-white text-xs"/>
          <textarea value={productDescription} onChange={e=>setProductDescription(e.target.value)} placeholder="Mô tả và hướng dẫn" rows={3} className="w-full px-3 py-2 rounded-xl border border-spa-border bg-white text-xs"/>
          <div className="grid grid-cols-2 gap-2"><input value={productImage} onChange={e=>setProductImage(e.target.value)} placeholder="URL ảnh sản phẩm" className="px-3 py-2 rounded-xl border border-spa-border bg-white text-xs"/><input type="number" value={productPriority} onChange={e=>setProductPriority(Number(e.target.value))} placeholder="Ưu tiên" className="px-3 py-2 rounded-xl border border-spa-border bg-white text-xs"/></div>
          <label className="text-xs flex items-center gap-2"><input type="checkbox" checked={productPublished} onChange={e=>setProductPublished(e.target.checked)} className="accent-spa-rose"/>Hiển thị trên website</label>
          {editingProductId && <button type="button" onClick={()=>{setEditingProductId(null);setProductName('');setProductDescription('');setProductPrice(0);setProductSize('');setProductImage('');setProductPriority(0);setProductPublished(true);}} className="text-xs text-spa-muted">Hủy chỉnh sửa</button>}
          <button className="w-full py-2 rounded-xl bg-spa-rose text-white text-xs font-semibold flex items-center justify-center gap-1"><Plus className="w-3.5 h-3.5"/>{editingProductId?'Lưu thay đổi':'Thêm sản phẩm'}</button>
        </form>
      </Card>

      {/* Backup & Database Status */}
      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-spa-rose" />
            <h2 className="text-sm font-bold text-spa-plum">Dữ liệu & Sao lưu</h2>
          </div>
          <Badge variant={repoMode === 'cloud' ? 'success' : 'neutral'}>
            {repoMode === 'cloud' ? 'Cloud Sync' : 'Local IndexedDB'}
          </Badge>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="py-2.5 rounded-xl bg-spa-cream border border-spa-border text-xs font-semibold text-spa-plum flex items-center justify-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            <span>Sao lưu JSON</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="py-2.5 rounded-xl bg-spa-rose-soft border border-spa-border text-xs font-semibold text-spa-rose-deep flex items-center justify-center gap-1.5"
          >
            <Upload className="w-4 h-4" />
            <span>Khôi phục JSON</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleImport}
            className="hidden"
          />
        </div>
      </Card>

      <button
        type="button"
        onClick={async () => {
          if ('serviceWorker' in navigator) {
            const regs = await navigator.serviceWorker.getRegistrations();
            await Promise.all(regs.map((r) => r.unregister()));
          }
          if ('caches' in window) {
            const keys = await caches.keys();
            await Promise.all(keys.map((k) => caches.delete(k)));
          }
          window.location.reload();
        }}
        className="w-full py-2.5 rounded-2xl border border-spa-border bg-spa-cream text-spa-plum text-xs font-semibold"
      >
        Cập nhật phiên bản mới (Xóa cache cũ)
      </button>

      <button
        type="button"
        onClick={logout}
        className="w-full py-3 rounded-2xl border border-spa-border bg-white text-spa-muted text-xs font-semibold flex items-center justify-center gap-1.5"
      >
        <LogOut className="w-4 h-4" />
        <span>Khóa / Đăng xuất cổng quản trị</span>
      </button>
    </MobileShell>
  );
}
