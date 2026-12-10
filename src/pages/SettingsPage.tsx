import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CreditCard,
  Download,
  Upload,
  Plus,
  Trash2,
  Phone,
  LogOut,
  Database,
  Clock,
  Sparkles,
} from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { PaymentModal } from '../components/customer/PaymentModal';
import { useToast } from '../components/ui/Toast';
import { useApp } from '../store/AppContext';
import type {
  CustomerPackage,
  ExportDataPayload,
  ServiceCategory,
} from '../types/models';
import { CATEGORY_LABELS, formatVND, generateId } from '../utils/format';

export function SettingsPage() {
  const {
    repoMode,
    settings,
    services,
    customers,
    packages,
    saveSettings,
    saveService,
    deleteService,
    recordPayment,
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

  const [newSrvName, setNewSrvName] = useState('');
  const [newSrvCat, setNewSrvCat] = useState<ServiceCategory>('skincare');
  const [newSrvCycle, setNewSrvCycle] = useState(14);
  const [newSrvSessions, setNewSrvSessions] = useState(6);
  const [newSrvPrice, setNewSrvPrice] = useState(2000000);

  const [paymentPkg, setPaymentPkg] = useState<CustomerPackage | null>(null);

  const debtList = useMemo(() => {
    const custMap = new Map(customers.map((c) => [c.id, c]));
    return packages
      .map((pkg) => ({
        pkg,
        customer: custMap.get(pkg.customerId),
        debt: Math.max(0, pkg.totalPrice - pkg.paidAmount),
      }))
      .filter((x) => x.debt > 0 && x.customer)
      .sort((a, b) => b.debt - a.debt);
  }, [packages, customers]);

  const totalDebt = useMemo(
    () => debtList.reduce((s, item) => s + item.debt, 0),
    [debtList]
  );

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    const parsedSlots = slotsText
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^\d{2}:\d{2}$/.test(s));

    await saveSettings({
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

  const handleAddService = async (e: FormEvent) => {
    e.preventDefault();
    if (!newSrvName.trim()) return;
    await saveService({
      id: generateId('srv'),
      name: newSrvName.trim(),
      category: newSrvCat,
      defaultCycleDays: Math.max(1, newSrvCycle),
      defaultSessions: Math.max(1, newSrvSessions),
      defaultPrice: Math.max(0, newSrvPrice),
      durationMinutes: 60,
    });
    setNewSrvName('');
    showToast('Đã thêm dịch vụ mới');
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
    <MobileShell title="Cài đặt & Công nợ" subtitle={settings.spaName}>
      {/* Debt Overview */}
      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-red-500" />
            <h2 className="text-sm font-bold text-spa-plum">
              Công nợ chưa thu ({debtList.length})
            </h2>
          </div>
          <Badge variant={totalDebt > 0 ? 'danger' : 'success'}>
            {formatVND(totalDebt)}
          </Badge>
        </div>

        {debtList.length === 0 ? (
          <p className="text-xs text-emerald-700 bg-emerald-50 p-3 rounded-xl">
            Hiện tại không có khách hàng nào còn công nợ.
          </p>
        ) : (
          <div className="space-y-2">
            {debtList.map(({ pkg, customer, debt }) => (
              <div
                key={pkg.id}
                className="p-3 rounded-xl bg-spa-cream border border-spa-border flex items-center justify-between gap-2"
              >
                <div
                  onClick={() => customer && navigate(`/customers/${customer.id}`)}
                  className="min-w-0 cursor-pointer"
                >
                  <p className="text-xs font-bold text-spa-plum truncate">
                    {customer?.fullName}
                  </p>
                  <p className="text-[11px] text-spa-muted truncate">{pkg.serviceName}</p>
                  <p className="text-xs font-bold text-red-600 mt-0.5">
                    Nợ: {formatVND(debt)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {customer && (
                    <a
                      href={`tel:${customer.phone}`}
                      className="p-2 rounded-xl bg-white border border-spa-border text-emerald-700"
                      aria-label="Gọi khách"
                    >
                      <Phone className="w-3.5 h-3.5" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setPaymentPkg(pkg)}
                    className="px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
                  >
                    Thu nợ
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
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
                SĐT Zalo nhận đặt lịch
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

          <div>
            <label className="block text-[11px] font-semibold text-spa-muted mb-1">
              Các khung giờ mặc định (cách nhau dấu phẩy)
            </label>
            <input
              value={slotsText}
              onChange={(e) => setSlotsText(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-spa-border text-xs"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5 items-center">
            <div>
              <label className="block text-[11px] font-semibold text-spa-muted mb-1">
                Sức chứa mặc định / ca
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={defaultCap}
                onChange={(e) => setDefaultCap(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-spa-border text-xs"
              />
            </div>
            <label className="flex items-center gap-2 pt-4 text-xs text-spa-plum cursor-pointer">
              <input
                type="checkbox"
                checked={holdPending}
                onChange={(e) => setHoldPending(e.target.checked)}
                className="w-4 h-4 accent-spa-rose"
              />
              <span>Giữ chỗ khi chờ duyệt</span>
            </label>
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
              <button
                type="button"
                onClick={async () => {
                  await deleteService(s.id);
                  showToast('Đã xóa dịch vụ', 'info');
                }}
                className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg shrink-0"
                aria-label="Xóa dịch vụ"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <form
          onSubmit={handleAddService}
          className="p-3 rounded-xl bg-spa-rose-soft/50 border border-spa-border space-y-2"
        >
          <p className="text-xs font-bold text-spa-plum">Thêm dịch vụ mẫu mới</p>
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
            <span>Thêm vào danh mục</span>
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

      <PaymentModal
        open={Boolean(paymentPkg)}
        onClose={() => setPaymentPkg(null)}
        pkg={paymentPkg}
        onConfirm={async (input) => {
          await recordPayment(input);
          showToast('Đã ghi nhận thu nợ');
        }}
      />
    </MobileShell>
  );
}
