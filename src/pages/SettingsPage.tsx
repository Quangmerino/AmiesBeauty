import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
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
  RefreshCw,
  Eye,
  EyeOff,
  Pencil,
} from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button, Field, FieldRow, IconButton, Input } from '../components/ui/form';
import { TechnicianFormModal } from '../components/settings/TechnicianFormModal';
import { useToast } from '../components/ui/Toast';
import { useApp } from '../store/AppContext';
import { ensureBudget, importCost, usage, limits } from '../utils/sparkBudget';
import { parseBackup } from '../utils/backup';
import type { Technician } from '../types/models';
import { PAY_TYPE_LABELS, summarizeTechnicianRules } from '../utils/commission';
import { formatShortVND, isValidVNPhone } from '../utils/format';
import { getFriendlyErrorMessage } from '../utils/errors';

export function SettingsPage() {
  const budget = usage();
  const {
    settings,
    services,
    products,
    saveSettings,
    exportData,
    importData,
    logout,
    today,
  } = useApp();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const ids = {
    spaName: useId(),
    spaPhone: useId(),
    spaZalo: useId(),
    spaAddress: useId(),
  };

  const [spaName, setSpaName] = useState(settings.spaName);
  const [spaPhone, setSpaPhone] = useState(settings.spaPhone);
  const [spaZaloPhone, setSpaZaloPhone] = useState(settings.spaZaloPhone);
  const [spaAddress, setSpaAddress] = useState(settings.spaAddress || '');
  /** Form thông tin Spa đang được sửa → không ghi đè khi settings đổi do thao tác khác (L24) */
  const [infoDirty, setInfoDirty] = useState(false);
  const [infoError, setInfoError] = useState('');
  const [savingInfo, setSavingInfo] = useState(false);

  useEffect(() => {
    if (infoDirty) return;
    setSpaName(settings.spaName);
    setSpaPhone(settings.spaPhone);
    setSpaZaloPhone(settings.spaZaloPhone);
    setSpaAddress(settings.spaAddress || '');
  }, [settings.spaName, settings.spaPhone, settings.spaZaloPhone, settings.spaAddress, infoDirty]);

  const editInfo = (setter: (v: string) => void) => (value: string) => {
    setter(value);
    setInfoDirty(true);
    setInfoError('');
  };

  const [showTechModal, setShowTechModal] = useState(false);
  const [editingTech, setEditingTech] = useState<Technician | undefined>(undefined);
  const [techBusyId, setTechBusyId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const technicians = settings.technicians || [];
  const publishedServicesCount = services.filter((s) => s.isPublished).length;
  const publishedProductsCount = products.filter((p) => p.isPublished).length;

  const handleSaveSettings = async (e?: FormEvent) => {
    e?.preventDefault();
    if (savingInfo) return;
    setInfoError('');
    if (!spaName.trim()) {
      const msg = 'Vui lòng nhập tên Spa.';
      setInfoError(msg);
      showToast(msg, 'error');
      return;
    }
    if (spaPhone.trim() && !isValidVNPhone(spaPhone)) {
      const msg = 'SĐT Hotline chưa đúng (10 số, bắt đầu bằng 0).';
      setInfoError(msg);
      showToast(msg, 'error');
      return;
    }
    if (spaZaloPhone.trim() && !isValidVNPhone(spaZaloPhone)) {
      const msg = 'SĐT Zalo chưa đúng (10 số, bắt đầu bằng 0).';
      setInfoError(msg);
      showToast(msg, 'error');
      return;
    }
    setSavingInfo(true);
    try {
      await saveSettings((prev) => ({
        ...prev,
        spaName: spaName.trim(),
        spaPhone: spaPhone.trim(),
        spaZaloPhone: spaZaloPhone.trim() || spaPhone.trim(),
        spaAddress: spaAddress.trim() || undefined,
      }));
      setInfoDirty(false);
      showToast('Đã lưu thông tin Spa thành công', 'success');
    } catch (err) {
      const msg = getFriendlyErrorMessage(err);
      setInfoError(msg);
      showToast(msg, 'error');
    } finally {
      setSavingInfo(false);
    }
  };

  const handleResetInfo = () => {
    setInfoDirty(false);
    setInfoError('');
  };

  const handleSaveTechnician = async (nextTech: Technician) => {
    const exists = technicians.some((t) => t.id === nextTech.id);
    await saveSettings((prev) => {
      const current = prev.technicians || [];
      const alreadyExists = current.some((t) => t.id === nextTech.id);
      const nextList = alreadyExists
        ? current.map((t) => (t.id === nextTech.id ? nextTech : t))
        : [...current, nextTech];
      return { ...prev, technicians: nextList };
    });
    showToast(
      exists ? `Đã cập nhật KTV ${nextTech.name}` : `Đã thêm KTV ${nextTech.name}`,
      'success'
    );
  };

  const handleToggleTechnician = async (tech: Technician) => {
    if (techBusyId) return;
    setTechBusyId(tech.id);
    try {
      await saveSettings((prev) => ({
        ...prev,
        technicians: (prev.technicians || []).map((t) =>
          t.id === tech.id ? { ...t, active: !t.active } : t
        ),
      }));
      showToast(
        tech.active ? `Đã ẩn KTV ${tech.name}` : `Đã bật lại KTV ${tech.name}`,
        'success'
      );
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setTechBusyId(null);
    }
  };

  const handleDeleteTechnician = async (tech: Technician) => {
    if (techBusyId) return;
    const ok = window.confirm(
      `Xóa hẳn KTV "${tech.name}"?\n\n` +
        'Lịch sử buổi làm/phiếu thu vẫn giữ tên KTV, nhưng ở báo cáo sẽ hiện "Không còn trong danh sách" ' +
        'và tiền tour của KTV này tính 0đ do mất mức tour.\n\n' +
        'Nên dùng nút "Ẩn" nếu KTV chỉ nghỉ làm. Vẫn xóa?'
    );
    if (!ok) return;
    setTechBusyId(tech.id);
    try {
      await saveSettings((prev) => ({
        ...prev,
        technicians: (prev.technicians || []).filter((t) => t.id !== tech.id),
      }));
      showToast(`Đã xóa KTV ${tech.name}`, 'success');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setTechBusyId(null);
    }
  };

  const handleExport = async () => {
    if (importing || exporting || !window.confirm('File JSON chứa hồ sơ, hình ảnh và giao dịch riêng tư. Chỉ lưu trên thiết bị tin cậy. Tiếp tục?')) return;
    setExporting(true);
    try {
      const data = await exportData();
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `amies-spa-backup-${today}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      // Hoãn thu hồi URL để Safari/iOS kịp tải file
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      showToast('Đã tải xuống file sao lưu .json', 'success');
    } catch (err) {
      showToast(`Sao lưu thất bại: ${getFriendlyErrorMessage(err)}`, 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const resetInput = () => {
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    if (!file) return;
    if (importing || exporting) return;
    setImporting(true);
    let started = false;
    try {
      if (file.size >= 800 * 1024 ** 2 && !window.confirm(
        'File từ 800 MiB trở lên, gần mức lưu trữ miễn phí 1 GiB. Chỉ tiếp tục khi đã kiểm tra đủ dung lượng trên Firestore. Tiếp tục đọc file?'
      )) return;
      const parsed = parseBackup(await file.text());
      const cost = importCost(parsed);
      ensureBudget(cost);
      if (!window.confirm(
        'Nhập gộp ' + parsed.customers.length + ' khách, ' + parsed.packages.length + ' gói, ' +
        parsed.payments.length + ' phiếu thu và ' + parsed.sessionLogs.length + ' buổi?\n' +
        'Dung lượng file ' + (file.size / 1024 ** 2).toFixed(2) + ' MiB. Kiểm tra dung lượng trống trước khi nhập.\n' +
        'Dự kiến ' + cost.writes + ' lượt ghi và ' + cost.deletes + ' lượt xóa.\n' +
        'Cài đặt và bản ghi trùng ID sẽ bị ghi đè. Các mục khác được giữ nguyên. ' +
        'Hãy sao lưu dữ liệu hiện tại trước khi tiếp tục.'
      )) return;
      started = true;
      await importData(parsed);
      // Cho phép form thông tin Spa nhận dữ liệu mới vừa khôi phục
      setInfoDirty(false);
      showToast('Khôi phục dữ liệu thành công', 'success');
    } catch (err) {
      showToast(`${started ? 'Có thể đã ghi một phần. Tải lại và kiểm tra trước khi nhập lại.' : 'Chưa ghi dữ liệu.'} ${getFriendlyErrorMessage(err)}`, 'error');
    } finally {
      setImporting(false);
      resetInput();
    }
  };

  const handleClearCache = async () => {
    if (clearingCache) return;
    if (!navigator.onLine) {
      showToast(
        'Đang mất mạng — không thể cập nhật lúc này (xóa cache khi offline sẽ làm app không mở được). Hãy thử lại khi có Wi-Fi/4G.',
        'error'
      );
      return;
    }
    if (
      !window.confirm(
        'Cập nhật phiên bản mới?\nApp sẽ xóa bộ nhớ đệm cũ và tải lại. Dữ liệu trên Cloud không bị ảnh hưởng.'
      )
    ) {
      return;
    }
    setClearingCache(true);
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      window.location.reload();
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
      setClearingCache(false);
    }
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    if (!window.confirm('Đăng xuất khỏi cổng quản trị trên thiết bị này?')) return;
    setLoggingOut(true);
    try {
      await logout();
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
      setLoggingOut(false);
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
            <p className="text-sm font-bold text-spa-plum">Dịch vụ &amp; Sản phẩm Website</p>
            <p className="text-xs text-spa-muted break-words">
              {services.length} dịch vụ ({publishedServicesCount} hiện web) •{' '}
              {products.length} sản phẩm ({publishedProductsCount} hiện web)
            </p>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-spa-rose-deep shrink-0" />
      </Card>

      {/* Industry News Shortcut */}
      <Card onClick={() => navigate('/news')} className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-spa-cream text-spa-rose-deep flex items-center justify-center shrink-0">
            <Newspaper className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-spa-plum">Tin tức chuyên ngành</p>
            <p className="text-xs text-spa-muted break-words">
              Kiến thức da liễu, xu hướng Nail &amp; Mi cập nhật hằng ngày
            </p>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-spa-muted shrink-0" />
      </Card>

      {/* Spa Info */}
      <Card>
        <form onSubmit={handleSaveSettings} noValidate className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Store className="w-4 h-4 text-spa-rose shrink-0" />
              <h2 className="text-sm font-bold text-spa-plum truncate">Thông tin Spa</h2>
            </div>
            {infoDirty && <Badge variant="warning">Chưa lưu</Badge>}
          </div>

          <Field label="Tên Spa" htmlFor={ids.spaName} required>
            <Input
              id={ids.spaName}
              value={spaName}
              onChange={(e) => editInfo(setSpaName)(e.target.value)}
              invalid={infoError.includes('tên Spa')}
            />
          </Field>

          <FieldRow>
            <Field label="SĐT Hotline" htmlFor={ids.spaPhone}>
              <Input
                id={ids.spaPhone}
                type="tel"
                inputMode="tel"
                value={spaPhone}
                onChange={(e) => editInfo(setSpaPhone)(e.target.value)}
                invalid={infoError.includes('Hotline')}
              />
            </Field>
            <Field label="SĐT Zalo Spa" htmlFor={ids.spaZalo}>
              <Input
                id={ids.spaZalo}
                type="tel"
                inputMode="tel"
                value={spaZaloPhone}
                onChange={(e) => editInfo(setSpaZaloPhone)(e.target.value)}
                placeholder="Mặc định = Hotline"
                invalid={infoError.includes('Zalo')}
              />
            </Field>
          </FieldRow>

          <Field label="Địa chỉ Spa" htmlFor={ids.spaAddress}>
            <Input
              id={ids.spaAddress}
              value={spaAddress}
              onChange={(e) => editInfo(setSpaAddress)(e.target.value)}
            />
          </Field>

          {infoError && (
            <p className="text-xs font-medium text-red-600" role="alert">
              {infoError}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            {infoDirty && (
              <Button
                variant="outline"
                className="flex-1 min-w-[120px]"
                onClick={handleResetInfo}
                disabled={savingInfo}
              >
                Hoàn tác
              </Button>
            )}
            <Button type="submit" className="flex-1 min-w-[160px]" loading={savingInfo}>
              {savingInfo ? 'Đang lưu...' : 'Lưu thông tin Spa'}
            </Button>
          </div>
        </form>
      </Card>

      {/* Technicians (KTV) Management */}
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Users className="w-4 h-4 text-spa-rose shrink-0" />
            <h2 className="text-sm font-bold text-spa-plum truncate">
              Đội ngũ Kỹ thuật viên ({technicians.length})
            </h2>
          </div>
          <Button
            size="sm"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={() => {
              setEditingTech(undefined);
              setShowTechModal(true);
            }}
          >
            Thêm KTV
          </Button>
        </div>

        {technicians.length === 0 ? (
          <p className="text-xs text-spa-muted py-2">
            Chưa có KTV nào. Bấm “Thêm KTV” để cài đặt chế độ lương và % chia sẻ doanh thu theo từng nhóm dịch vụ.
          </p>
        ) : (
          <div className="space-y-2">
            {technicians.map((t) => {
              const payType = t.payType || 'commission_only';
              return (
                <div
                  key={t.id}
                  className="p-3 rounded-xl bg-spa-cream border border-spa-border space-y-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-semibold text-spa-plum truncate max-w-full">
                          {t.name}
                        </p>
                        <Badge variant={t.active ? 'success' : 'neutral'}>
                          {t.active ? 'Đang làm' : 'Đã ẩn'}
                        </Badge>
                        <Badge variant={payType === 'commission_only' ? 'rose' : 'warning'}>
                          {PAY_TYPE_LABELS[payType]}
                        </Badge>
                      </div>
                      <p className="text-xs text-spa-muted break-words">
                        {t.role || 'Kỹ thuật viên'}
                        {payType === 'base_salary' && t.baseSalary
                          ? ` • Lương cứng ${formatShortVND(t.baseSalary)}`
                          : ''}
                      </p>
                      <p className="text-xs font-medium text-spa-plum/90 break-words">
                        {summarizeTechnicianRules(t)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-spa-border/60">
                    <Button
                      size="sm"
                      variant="secondary"
                      leftIcon={<Pencil className="w-3.5 h-3.5" />}
                      onClick={() => {
                        setEditingTech(t);
                        setShowTechModal(true);
                      }}
                    >
                      Sửa mức chia
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      loading={techBusyId === t.id}
                      disabled={Boolean(techBusyId) && techBusyId !== t.id}
                      leftIcon={t.active ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      onClick={() => handleToggleTechnician(t)}
                    >
                      {t.active ? 'Ẩn' : 'Bật lại'}
                    </Button>
                    <IconButton
                      label={`Xóa KTV ${t.name}`}
                      variant="danger"
                      className="ml-auto"
                      disabled={Boolean(techBusyId)}
                      onClick={() => handleDeleteTechnician(t)}
                    >
                      <Trash2 className="w-4 h-4" />
                    </IconButton>
                  </div>
                </div>
              );
            })}
            <p className="text-xs text-spa-muted">
              KTV nghỉ làm: bấm “Ẩn” để giữ nguyên mức chia doanh thu trong báo cáo lịch sử.
            </p>
          </div>
        )}
      </Card>

      {/* Backup & Database Status */}
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-spa-rose shrink-0" />
            <h2 className="text-sm font-bold text-spa-plum">Dữ liệu &amp; Sao lưu</h2>
          </div>
          <Badge variant="success">Firebase Cloud</Badge>
        </div>
        <div className="rounded-xl bg-spa-cream p-3 text-xs text-spa-muted space-y-1">
          <p className="font-semibold text-spa-plum">Ngưỡng dự phòng trên trình duyệt này</p>
          <p>Hôm nay · Đọc {budget.reads.toLocaleString('vi-VN')}/{limits.reads.toLocaleString('vi-VN')} · Ghi {budget.writes.toLocaleString('vi-VN')}/{limits.writes.toLocaleString('vi-VN')} · Xóa {budget.deletes.toLocaleString('vi-VN')}/{limits.deletes.toLocaleString('vi-VN')}</p>
          <p>Tháng này · Tải về khoảng {(budget.bytes / 1024 ** 3).toFixed(2)}/{limits.bytes / 1024 ** 3} GiB</p>
          <p>Ước tính theo giờ Thái Bình Dương. Xem Firestore Usage để kiểm tra toàn dự án và dung lượng lưu trữ (miễn phí 1 GiB).</p>
        </div>

        <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2">
          <Button
            variant="secondary"
            block
            disabled={importing}
            loading={exporting}
            leftIcon={<Download className="w-4 h-4" />}
            onClick={handleExport}
          >
            Sao lưu JSON
          </Button>
          <Button
            variant="soft"
            block
            disabled={exporting}
            loading={importing}
            leftIcon={<Upload className="w-4 h-4" />}
            onClick={() => fileInputRef.current?.click()}
          >
            Khôi phục JSON
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImport}
            className="hidden"
          />
        </div>
      </Card>

      <Button
        variant="secondary"
        block
        loading={clearingCache}
        leftIcon={<RefreshCw className="w-4 h-4" />}
        onClick={handleClearCache}
      >
        Cập nhật phiên bản mới (Xóa cache cũ)
      </Button>

      <Button
        variant="outline"
        block
        loading={loggingOut}
        leftIcon={<LogOut className="w-4 h-4" />}
        onClick={handleLogout}
      >
        Khóa / Đăng xuất cổng quản trị
      </Button>

      <TechnicianFormModal
        open={showTechModal}
        onClose={() => setShowTechModal(false)}
        initial={editingTech}
        existingTechnicians={technicians}
        onSave={handleSaveTechnician}
      />
    </MobileShell>
  );
}
