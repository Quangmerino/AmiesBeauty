import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Download,
  Upload,
  Plus,
  Trash2,
  LogOut,
  Database,
  Store,
  Users,
  Newspaper,
  ChevronRight,
  Globe,
} from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { useToast } from '../components/ui/Toast';
import { useApp } from '../store/AppContext';
import type { ExportDataPayload, Technician } from '../types/models';
import { formatVND, generateId } from '../utils/format';
import { getFriendlyErrorMessage } from '../utils/errors';

export function SettingsPage() {
  const {
    settings,
    services,
    products,
    saveSettings,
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

  useEffect(() => {
    setSpaName(settings.spaName);
    setSpaPhone(settings.spaPhone);
    setSpaZaloPhone(settings.spaZaloPhone);
    setSpaAddress(settings.spaAddress || '');
  }, [settings]);

  const [techName, setTechName] = useState('');
  const [techRole, setTechRole] = useState('KTV Chăm sóc da');
  const [techCommission, setTechCommission] = useState(50000);

  const technicians = settings.technicians || [];
  const publishedServicesCount = services.filter((s) => s.isPublished).length;
  const publishedProductsCount = products.filter((p) => p.isPublished).length;

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!spaName.trim()) {
      showToast('Vui lòng nhập tên Spa.', 'error');
      return;
    }
    try {
      await saveSettings({
        ...settings,
        spaName: spaName.trim(),
        spaPhone: spaPhone.trim(),
        spaZaloPhone: spaZaloPhone.trim() || spaPhone.trim(),
        spaAddress: spaAddress.trim() || undefined,
      });
      showToast('Đã lưu thông tin Spa thành công');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleAddTechnician = async (e: FormEvent) => {
    e.preventDefault();
    if (!techName.trim()) {
      showToast('Vui lòng nhập tên Kỹ thuật viên.', 'error');
      return;
    }
    try {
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
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleToggleTechnician = async (id: string) => {
    try {
      const next = technicians.map((t) =>
        t.id === id ? { ...t, active: !t.active } : t
      );
      await saveSettings({ ...settings, technicians: next });
      showToast('Đã cập nhật trạng thái KTV');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleDeleteTechnician = async (id: string) => {
    try {
      const next = technicians.filter((t) => t.id !== id);
      await saveSettings({ ...settings, technicians: next });
      showToast('Đã xóa KTV', 'info');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    }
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
      {/* Website Catalog Shortcut */}
      <Card
        onClick={() => navigate('/catalog')}
        className="flex items-center justify-between gap-3 bg-gradient-to-r from-spa-rose-soft/80 to-white border-spa-rose/30"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-spa-rose text-white flex items-center justify-center shrink-0 shadow-soft">
            <Globe className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-spa-plum">
              Dịch vụ & Sản phẩm Website
            </p>
            <p className="text-[11px] text-spa-muted truncate">
              {services.length} dịch vụ ({publishedServicesCount} hiện web) •{' '}
              {products.length} sản phẩm ({publishedProductsCount} hiện web)
            </p>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-spa-rose-deep shrink-0" />
      </Card>

      {/* Industry News Shortcut */}
      <Card
        onClick={() => navigate('/news')}
        className="flex items-center justify-between gap-3"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-spa-cream text-spa-rose-deep flex items-center justify-center shrink-0">
            <Newspaper className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-spa-plum">Tin tức chuyên ngành</p>
            <p className="text-[11px] text-spa-muted truncate">
              Kiến thức da liễu, xu hướng Nail & Mi cập nhật hằng ngày
            </p>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-spa-muted shrink-0" />
      </Card>

      {/* Spa Info */}
      <Card>
        <form onSubmit={handleSaveSettings} className="space-y-3">
          <div className="flex items-center gap-2">
            <Store className="w-4 h-4 text-spa-rose" />
            <h2 className="text-sm font-bold text-spa-plum">Thông tin Spa</h2>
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
            Lưu thông tin Spa
          </button>
        </form>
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
          className="p-3 rounded-xl bg-spa-rose-soft/50 border border-spa-border space-y-2.5 overflow-hidden"
        >
          <p className="text-xs font-bold text-spa-plum">Thêm Kỹ thuật viên mới</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              value={techName}
              onChange={(e) => setTechName(e.target.value)}
              placeholder="Tên KTV (VD: KTV Lan)"
              className="w-full min-w-0 px-3 py-2 rounded-xl border border-spa-border bg-white text-xs"
            />
            <input
              value={techRole}
              onChange={(e) => setTechRole(e.target.value)}
              placeholder="Chuyên môn..."
              className="w-full min-w-0 px-3 py-2 rounded-xl border border-spa-border bg-white text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-spa-muted mb-1">
              Tiền tour / buổi (VNĐ)
            </label>
            <input
              type="number"
              min={0}
              step={10000}
              value={techCommission}
              onChange={(e) => setTechCommission(Number(e.target.value))}
              placeholder="VD: 50000"
              className="w-full min-w-0 px-3 py-2 rounded-xl border border-spa-border bg-white text-xs"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-spa-rose text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-soft"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm Kỹ thuật viên</span>
          </button>
        </form>
      </Card>

      {/* Backup & Database Status */}
      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-spa-rose" />
            <h2 className="text-sm font-bold text-spa-plum">Dữ liệu & Sao lưu</h2>
          </div>
          <Badge variant="success">Firebase Cloud</Badge>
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
