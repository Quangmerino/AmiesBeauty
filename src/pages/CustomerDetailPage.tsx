import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Phone,
  Edit3,
  AlertTriangle,
  Plus,
  CheckCircle2,
  CreditCard,
  MessageCircle,
  Sparkles,
  Trash2,
  Camera,
  Image as ImageIcon,
  PauseCircle,
  PlayCircle,
  Undo2,
  Columns2,
  Share2,
  CalendarPlus,
  ChevronRight,
} from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { Button, IconButton, Input, Segmented } from '../components/ui/form';
import { ProgressBar } from '../components/ui/ProgressBar';
import { SessionDots } from '../components/ui/SessionDots';
import { EmptyState } from '../components/ui/EmptyState';
import { CustomerFormModal } from '../components/customer/CustomerFormModal';
import { PackageFormModal } from '../components/customer/PackageFormModal';
import { CheckinModal } from '../components/customer/CheckinModal';
import { PaymentModal } from '../components/customer/PaymentModal';
import { PhotoCompareModal } from '../components/customer/PhotoCompareModal';
import { CareCardModal } from '../components/customer/CareCardModal';
import { CreateDebtModal } from '../components/finance/CreateDebtModal';
import { useToast } from '../components/ui/Toast';
import { useApp } from '../store/AppContext';
import type { CustomerPackage, CustomerPhoto, PaymentRecord, SessionLog } from '../types/models';
import {
  CATEGORY_LABELS,
  CUSTOMER_SERVICE_GROUP_MAP,
  CUSTOMER_SOURCE_LABELS,
  PAYMENT_TYPE_LABELS,
  PHOTO_TAG_LABELS,
  addDaysISO,
  diffDaysFromToday,
  normalizePhone,
  formatDateVN,
  formatShortVND,
  formatVND,
  generateId,
  getEffectiveCustomerServices,
} from '../utils/format';
import { compressImageFile } from '../utils/image';
import { getFriendlyErrorMessage } from '../utils/errors';
import { zaloFeedback, openZaloWithDebtReminder, openZaloWithReminder } from '../services/zaloService';

type DetailTab = 'profile' | 'packages' | 'payments';
type PhotoTag = 'before' | 'after' | 'progress';

const CONTACT_TILE =
  'min-h-[56px] rounded-xl text-xs font-semibold border flex flex-col items-center justify-center gap-1 px-1 transition active:scale-[0.98]';

export function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>();
  return <CustomerDetail key={id} id={id} />;
}

function CustomerDetail({ id }: { id?: string }) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const {
    today,
    settings,
    services,
    customers,
    packages,
    sessionLogs,
    payments,
    loadCustomerHistory,
    editCustomer,
    deleteCustomer,
    listCustomerPhotos,
    saveCustomerPhoto,
    updatePhotoDetails,
    deleteCustomerPhoto,
    savePackage,
    deletePackage,
    checkinSession,
    undoSessionLog,
    isLatestLogOfPackage,
    recordPayment,
    deletePayment,
  } = useApp();

  const initialTabParam = searchParams.get('tab');
  const [tab, setTab] = useState<DetailTab>(
    initialTabParam === 'packages' || initialTabParam === 'payments' ? initialTabParam : 'profile'
  );
  const [showEditCustomer, setShowEditCustomer] = useState(false);
  const [showAddPackage, setShowAddPackage] = useState(false);
  const [editingPkg, setEditingPkg] = useState<CustomerPackage | null>(null);
  const [checkinPkg, setCheckinPkg] = useState<CustomerPackage | null>(null);
  const [paymentPkg, setPaymentPkg] = useState<CustomerPackage | null>(null);
  const [paymentNote, setPaymentNote] = useState<string | undefined>(undefined);
  const [showDebtPicker, setShowDebtPicker] = useState(false);
  const [showCreateDebt, setShowCreateDebt] = useState(false);
  const [careCardPkg, setCareCardPkg] = useState<CustomerPackage | null>(null);
  const [showCompare, setShowCompare] = useState(false);
  const [previewPhoto, setPreviewPhoto] = useState<CustomerPhoto | null>(null);
  const [photos, setPhotos] = useState<CustomerPhoto[]>([]);
  const [photosLoaded, setPhotosLoaded] = useState(false);
  const [photosLoading, setPhotosLoading] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [deletingCustomer, setDeletingCustomer] = useState(false);
  const [busyPkgId, setBusyPkgId] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const customer = useMemo(() => customers.find((c) => c.id === id), [customers, id]);

  const loadPhotos = async () => {
    if (!id || photosLoading || photosLoaded) return;
    setPhotosLoading(true);
    try {
      setPhotos(await listCustomerPhotos(id));
      setPhotosLoaded(true);
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setPhotosLoading(false);
    }
  };

  useEffect(() => {
    if (!id) return;
    let active = true;
    loadCustomerHistory(id).catch(err => {
      if (active) showToast(getFriendlyErrorMessage(err), 'error');
    });
    return () => { active = false; };
  }, [id, loadCustomerHistory, showToast]);

  const custPackages = useMemo(() => packages.filter((p) => p.customerId === id), [packages, id]);
  const custTreatmentPackages = useMemo(
    () => custPackages.filter((p) => p.kind !== 'debt'),
    [custPackages]
  );

  const pkgById = useMemo(() => {
    const map = new Map<string, CustomerPackage>();
    for (const p of custPackages) map.set(p.id, p);
    return map;
  }, [custPackages]);

  const custLogs = useMemo(() => sessionLogs.filter((l) => l.customerId === id), [sessionLogs, id]);

  const custPayments = useMemo(() => payments.filter((p) => p.customerId === id), [payments, id]);

  const financialSummary = useMemo(() => {
    const total = custPackages.reduce((s, p) => s + p.totalPrice, 0);
    const paid = custPackages.reduce((s, p) => s + p.paidAmount, 0);
    return { total, paid, debt: Math.max(0, total - paid) };
  }, [custPackages]);

  if (!customer) {
    return (
      <MobileShell title="Hồ sơ khách hàng">
        <EmptyState
          icon={<Sparkles className="w-6 h-6" />}
          title="Không tìm thấy khách hàng"
          action={<Button onClick={() => navigate('/customers')}>Quay lại danh sách</Button>}
        />
      </MobileShell>
    );
  }

  const customerServices = getEffectiveCustomerServices(customer);
  const isOnlySkincare = customerServices.length === 1 && customerServices[0] === 'skincare';
  const indebtedPackages = custPackages.filter((p) => p.totalPrice - p.paidAmount > 0);

  const openPayment = (pkg: CustomerPackage, note?: string) => {
    setPaymentNote(note);
    setPaymentPkg(pkg);
  };

  const handleCollectDebtNow = () => {
    if (indebtedPackages.length === 0) return;
    if (indebtedPackages.length === 1) {
      openPayment(indebtedPackages[0]);
      return;
    }
    // L7: nhiều gói nợ → cho chọn gói
    setShowDebtPicker(true);
  };

  const handleZaloDebtReminder = async (targetPkg?: CustomerPackage) => {
    const items = targetPkg
      ? [
          {
            serviceName: targetPkg.serviceName,
            debt: Math.max(0, targetPkg.totalPrice - targetPkg.paidAmount),
          },
        ]
      : indebtedPackages.map((p) => ({
          serviceName: p.serviceName,
          debt: Math.max(0, p.totalPrice - p.paidAmount),
        }));
    const total = items.reduce((s, i) => s + i.debt, 0);
    if (total <= 0) return;
    try {
      const copied = await openZaloWithDebtReminder({
        spaName: settings.spaName,
        customerName: customer.fullName,
        phone: customer.phone,
        totalDebt: total,
        items,
      });
      showToast(zaloFeedback(copied), copied ? 'success' : 'info');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleZalo = async () => {
    const firstActive = custPackages.find((p) => p.status === 'active' && p.kind !== 'debt' && p.usedSessions < p.totalSessions);
    try {
      const copied = await openZaloWithReminder({
        spaName: settings.spaName,
        customerName: customer.fullName,
        phone: customer.phone,
        serviceName: firstActive?.serviceName || 'chăm sóc da',
        remainingSessions: firstActive
          ? Math.max(0, firstActive.totalSessions - firstActive.usedSessions)
          : undefined,
        dueDate: firstActive?.nextDueDate,
      });
      showToast(zaloFeedback(copied), copied ? 'success' : 'info');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleDeleteCustomer = async () => {
    if (deletingCustomer || uploadingPhoto || photoBusy) return;
    if (
      !window.confirm(
        `Xóa hồ sơ khách hàng ${customer.fullName}? Toàn bộ gói dịch vụ, lịch sử buổi làm và ảnh của khách sẽ bị xóa. Lịch hẹn giữ lại thông tin liên hệ nhưng gỡ liên kết hồ sơ. Phiếu thu vẫn tính vào doanh thu.`
      )
    ) {
      return;
    }
    setDeletingCustomer(true);
    try {
      await deleteCustomer(customer.id);
      showToast('Đã xóa hồ sơ khách hàng', 'info');
      navigate('/customers');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setDeletingCustomer(false);
    }
  };

  // L6: bảo lưu ghi lại ngày bắt đầu; mở lại thì dời ngày hẹn theo số ngày bảo lưu
  const handleTogglePausePackage = async (pkg: CustomerPackage) => {
    if (busyPkgId) return;
    setBusyPkgId(pkg.id);
    try {
      if (pkg.status === 'paused') {
        const pausedDays = pkg.pausedAt ? Math.max(0, -diffDaysFromToday(pkg.pausedAt)) : 0;
        const remaining = Math.max(0, pkg.totalSessions - pkg.usedSessions);
        let nextDue: string | undefined = pkg.nextDueDate
          ? addDaysISO(pkg.nextDueDate, pausedDays)
          : undefined;
        if (remaining > 0 && (!nextDue || nextDue < today)) nextDue = today;
        if (remaining === 0) nextDue = undefined;
        await savePackage({
          ...pkg,
          status: remaining > 0 ? 'active' : 'completed',
          nextDueDate: nextDue,
          pausedAt: undefined,
        });
        showToast(
          nextDue
            ? `Đã mở lại gói • hẹn buổi tiếp theo ${formatDateVN(nextDue)}`
            : 'Đã mở lại gói',
          'success'
        );
      } else {
        await savePackage({ ...pkg, status: 'paused', pausedAt: today });
        showToast('Đã bảo lưu (tạm dừng) gói', 'success');
      }
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setBusyPkgId(null);
    }
  };

  const handleOpenCheckin = (pkg: CustomerPackage) => {
    if (
      pkg.expiresAt &&
      pkg.expiresAt < today &&
      !window.confirm(
        `Gói "${pkg.serviceName}" đã hết hạn từ ${formatDateVN(pkg.expiresAt)}. Bạn vẫn muốn check-in?`
      )
    ) {
      return;
    }
    setCheckinPkg(pkg);
  };

  const handleDeletePackage = async (pkg: CustomerPackage) => {
    if (
      !window.confirm(
        `Xóa gói "${pkg.serviceName}"? Lịch sử buổi làm sẽ bị xóa, lịch hẹn được gỡ liên kết gói. Phiếu thu vẫn được giữ lại trong doanh thu.`
      )
    ) {
      return;
    }
    try {
      await deletePackage(pkg.id);
      showToast('Đã xóa gói dịch vụ', 'info');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleUndoLog = async (log: SessionLog) => {
    const pkgName = pkgById.get(log.packageId)?.serviceName;
    if (
      !window.confirm(
        `Hoàn tác buổi #${log.sessionNumber} (${formatDateVN(log.date)})${pkgName ? ` của gói "${pkgName}"` : ''}? Gói sẽ được cộng lại 1 buổi.`
      )
    ) {
      return;
    }
    try {
      await undoSessionLog(log);
      showToast('Đã hoàn tác buổi check-in', 'info');
      setPhotos(prev => prev.filter(p => p.sessionLogId !== log.id));
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleDeletePayment = async (pay: PaymentRecord) => {
    if (!window.confirm(`Xóa khoản thu ${formatVND(pay.amount)} ngày ${formatDateVN(pay.paidAt)}?`)) {
      return;
    }
    try {
      await deletePayment(pay);
      showToast('Đã xóa khoản thu & cập nhật lại công nợ', 'info');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleQuickPhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadingPhoto(true);
    const added: CustomerPhoto[] = [];
    let failed = 0;
    let lastError: unknown = null;
    try {
      for (const file of files) {
        try {
          const dataUrl = await compressImageFile(file);
          const photo: CustomerPhoto = {
            id: generateId('photo'),
            dataUrl,
            takenAt: today,
            tag: photos.length === 0 && added.length === 0 ? 'before' : 'progress',
          };
          await saveCustomerPhoto(customer.id, photo);
          added.push(photo);
        } catch (err) {
          failed += 1;
          lastError = err;
        }
      }
      if (added.length > 0) {
        setPhotos((prev) => [...added, ...prev]);
        showToast(`Đã thêm ${added.length} ảnh`, 'success');
      }
      if (failed > 0) {
        showToast(
          `Không tải được ${failed} ảnh: ${getFriendlyErrorMessage(lastError)}`,
          'error'
        );
      }
    } finally {
      setUploadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const originalPhoto = photos.find(p => p.id === previewPhoto?.id);
  const photoChanged = Boolean(previewPhoto && originalPhoto && (
    (previewPhoto.tag || 'progress') !== (originalPhoto.tag || 'progress') ||
    (previewPhoto.caption || '').trim() !== (originalPhoto.caption || '')
  ));

  const handleSavePhotoDetails = async (photo: CustomerPhoto) => {
    if (!photoChanged || photoBusy) return;
    setPhotoBusy(true);
    try {
      const updated = { ...photo, caption: photo.caption?.trim() || undefined };
      await updatePhotoDetails(customer.id, photo.id, { tag: updated.tag, caption: updated.caption });
      setPhotos(prev => prev.map(p => p.id === photo.id ? updated : p));
      setPreviewPhoto(null);
      showToast('Đã lưu nhãn và chú thích ảnh', 'success');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleDeletePhoto = async (photo: CustomerPhoto) => {
    if (photoBusy) return;
    if (!window.confirm(`Xóa ảnh ngày ${formatDateVN(photo.takenAt)}? Thao tác này không thể hoàn tác.`)) {
      return;
    }
    setPhotoBusy(true);
    try {
      await deleteCustomerPhoto(customer.id, photo.id);
      setPhotos((prev) => prev.filter((p) => p.id !== photo.id));
      setPreviewPhoto(null);
      showToast('Đã xóa ảnh', 'info');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setPhotoBusy(false);
    }
  };

  const openAddPackage = () => {
    setEditingPkg(null);
    setShowAddPackage(true);
  };

  return (
    <MobileShell
      title={customer.fullName}
      subtitle={customer.phone}
      rightAction={
        <Button
          size="sm"
          variant="outline"
          onClick={() => navigate('/customers')}
          leftIcon={<ArrowLeft className="w-4 h-4" />}
        >
          Danh sách
        </Button>
      }
    >
      {/* Quick Contact Bar */}
      <Card className="grid grid-cols-2 min-[380px]:grid-cols-4 gap-2">
        <a
          href={normalizePhone(customer.phone) ? `tel:${normalizePhone(customer.phone)}` : undefined}
          aria-disabled={!normalizePhone(customer.phone)}
          className={`${CONTACT_TILE} bg-emerald-50 text-emerald-700 border-emerald-200`}
        >
          <Phone className="w-4 h-4" />
          <span>{normalizePhone(customer.phone) ? 'Gọi' : 'Thiếu SĐT'}</span>
        </a>
        <button
          type="button"
          onClick={handleZalo}
          className={`${CONTACT_TILE} bg-sky-50 text-sky-700 border-sky-200`}
        >
          <MessageCircle className="w-4 h-4" />
          <span>Zalo</span>
        </button>
        <button
          type="button"
          onClick={() => navigate(`/bookings?customerId=${customer.id}&new=1`)}
          className={`${CONTACT_TILE} bg-amber-50 text-amber-800 border-amber-200`}
        >
          <CalendarPlus className="w-4 h-4" />
          <span>Hẹn lịch</span>
        </button>
        <button
          type="button"
          onClick={() => setShowEditCustomer(true)}
          className={`${CONTACT_TILE} bg-spa-rose-soft text-spa-rose-deep border-spa-rose/20`}
        >
          <Edit3 className="w-4 h-4" />
          <span>Sửa HS</span>
        </button>
      </Card>

      {/* Sub-tabs */}
      <Segmented
        ariaLabel="Mục hồ sơ"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'profile', label: 'Hồ sơ & DV' },
          { value: 'packages', label: `Gói (${custPackages.length})` },
          {
            value: 'payments',
            label:
              financialSummary.debt > 0 ? (
                <span className="text-red-600">Nợ {formatShortVND(financialSummary.debt)}</span>
              ) : (
                'Công nợ'
              ),
          },
        ]}
      />

      {/* TAB 1: PROFILE & SERVICES */}
      {tab === 'profile' && (
        <div className="space-y-3">
          {customer.allergies && (
            <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-red-700">Cảnh báo dị ứng / Chống chỉ định</p>
                <p className="text-sm text-red-600 mt-0.5 break-words">{customer.allergies}</p>
              </div>
            </div>
          )}

          <Card className="space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-xs font-bold uppercase tracking-wider text-spa-muted">
                Dịch vụ & Tag khách hàng
              </h3>
              <div className="flex flex-wrap items-center gap-1.5">
                {customer.source && (
                  <Badge variant="neutral">{CUSTOMER_SOURCE_LABELS[customer.source]}</Badge>
                )}
                {customer.birthday && (
                  <span className="text-xs text-spa-muted">SN: {formatDateVN(customer.birthday)}</span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {customerServices.map((grp) => (
                <Badge key={grp} variant="rose">
                  {CUSTOMER_SERVICE_GROUP_MAP[grp]?.label || grp}
                </Badge>
              ))}
            </div>

            {customer.skinConditions.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 pt-2 border-t border-spa-border/60">
                {customer.skinConditions.map((tag) => (
                  <Badge key={tag} variant="default" className="max-w-full">
                    <span className="truncate">{tag}</span>
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="text-xs text-spa-muted">Chưa gắn tag tình trạng / nhu cầu.</p>
            )}
          </Card>

          {/* Service-specific detail cards */}
          {customerServices.map((grp) => {
            const cfg = CUSTOMER_SERVICE_GROUP_MAP[grp];
            if (grp === 'skincare') {
              return (
                <Card key="skincare" className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-spa-muted">
                    Chi tiết • {cfg.label}
                  </h3>
                  <div>
                    <p className="text-xs font-semibold text-spa-plum mb-1">
                      {cfg.fields.conditionLabel}
                    </p>
                    <p className="text-sm text-spa-muted leading-relaxed break-words whitespace-pre-line">
                      {customer.pathologyNotes || 'Chưa có ghi chú.'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-spa-plum mb-1">
                      {cfg.fields.preferenceLabel}
                    </p>
                    <p className="text-sm text-spa-muted leading-relaxed break-words whitespace-pre-line">
                      {customer.treatmentProtocol || 'Chưa cập nhật phác đồ.'}
                    </p>
                  </div>
                  {customer.homecareNotes && (
                    <div>
                      <p className="text-xs font-semibold text-spa-plum mb-1">
                        {cfg.fields.productOrSpecLabel}
                      </p>
                      <p className="text-sm text-spa-muted leading-relaxed break-words">
                        {customer.homecareNotes}
                      </p>
                    </div>
                  )}
                  {customer.deviceSettings && (
                    <div className="p-2.5 rounded-xl bg-spa-cream border border-spa-border">
                      <p className="text-xs font-semibold text-spa-rose-deep">
                        {cfg.fields.extraSpecLabel}
                      </p>
                      <p className="text-sm text-spa-plum mt-0.5 break-words">
                        {customer.deviceSettings}
                      </p>
                    </div>
                  )}
                </Card>
              );
            }

            const detail = customer.serviceDetails?.[grp];
            return (
              <Card key={grp} className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-spa-muted">
                  Chi tiết • {cfg.label}
                </h3>
                {!detail?.conditionNote && !detail?.preferenceNote && !detail?.productOrSpec ? (
                  <p className="text-xs text-spa-muted">
                    Chưa có ghi chú chi tiết cho dịch vụ {cfg.label.toLowerCase()}. Bấm "Sửa HS" để bổ sung.
                  </p>
                ) : (
                  <>
                    {detail?.conditionNote && (
                      <div>
                        <p className="text-xs font-semibold text-spa-plum mb-1">
                          {cfg.fields.conditionLabel}
                        </p>
                        <p className="text-sm text-spa-muted leading-relaxed break-words whitespace-pre-line">
                          {detail.conditionNote}
                        </p>
                      </div>
                    )}
                    {detail?.preferenceNote && (
                      <div>
                        <p className="text-xs font-semibold text-spa-plum mb-1">
                          {cfg.fields.preferenceLabel}
                        </p>
                        <p className="text-sm text-spa-muted leading-relaxed break-words">
                          {detail.preferenceNote}
                        </p>
                      </div>
                    )}
                    {detail?.productOrSpec && (
                      <div className="p-2.5 rounded-xl bg-spa-cream border border-spa-border">
                        <p className="text-xs font-semibold text-spa-rose-deep">
                          {cfg.fields.productOrSpecLabel}
                        </p>
                        <p className="text-sm text-spa-plum mt-0.5 break-words">
                          {detail.productOrSpec}
                        </p>
                      </div>
                    )}
                  </>
                )}
              </Card>
            );
          })}

          <Card className="space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-xs font-bold uppercase tracking-wider text-spa-muted">
                {isOnlySkincare ? 'Hình ảnh da' : 'Hình ảnh hồ sơ'}
                {photosLoaded && ' (' + photos.length + ')'}
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                {!photosLoaded && (
                  <Button size="sm" variant="soft" loading={photosLoading} onClick={loadPhotos}>
                    Xem ảnh
                  </Button>
                )}
                {photos.length >= 2 && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setShowCompare(true)}
                    leftIcon={<Columns2 className="w-4 h-4" />}
                  >
                    So sánh
                  </Button>
                )}
                {photosLoaded && <Button
                  size="sm"
                  variant="soft"
                  disabled={deletingCustomer}
                  onClick={() => photoInputRef.current?.click()}
                  loading={uploadingPhoto}
                  leftIcon={<Camera className="w-4 h-4" />}
                >
                  {uploadingPhoto ? 'Đang tải...' : 'Thêm ảnh'}
                </Button>}
              </div>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleQuickPhotoUpload}
                className="hidden"
              />
            </div>

            {photos.length > 0 ? (
              <div className="grid grid-cols-3 gap-2">
                {photos.map((photo) => (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => setPreviewPhoto(photo)}
                    aria-label={`Xem ảnh ngày ${formatDateVN(photo.takenAt)}`}
                    className="relative rounded-xl overflow-hidden border border-spa-border bg-spa-cream aspect-square"
                  >
                    <img
                      src={photo.dataUrl}
                      alt={photo.caption || 'Ảnh tình trạng da'}
                      className="w-full h-full object-cover"
                    />
                    {photo.tag && (
                      <span
                        className={`absolute top-1 left-1 px-1.5 py-0.5 rounded text-xs font-semibold text-white ${
                          photo.tag === 'before'
                            ? 'bg-amber-600/90'
                            : photo.tag === 'after'
                              ? 'bg-emerald-600/90'
                              : 'bg-spa-rose-deep/90'
                        }`}
                      >
                        {PHOTO_TAG_LABELS[photo.tag]}
                      </span>
                    )}
                    <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/60 text-[11px] text-white">
                      {formatDateVN(photo.takenAt).slice(0, 5)}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="py-5 px-3 text-center rounded-xl border border-dashed border-spa-border bg-spa-cream/40">
                <ImageIcon className="w-6 h-6 text-spa-muted mx-auto mb-1 opacity-60" />
                <p className="text-xs text-spa-muted">
                  {photosLoading
                    ? 'Đang tải ảnh...'
                    : !photosLoaded ? 'Bấm “Xem ảnh” để tải thư viện và thêm ảnh.'
                    : 'Chưa có ảnh. Bấm "Thêm ảnh" để lưu ảnh trước/sau điều trị.'}
                </p>
              </div>
            )}
          </Card>

          <Button
            variant="danger"
            block
            onClick={handleDeleteCustomer}
            loading={deletingCustomer}
            disabled={uploadingPhoto || photoBusy}
            leftIcon={<Trash2 className="w-4 h-4" />}
          >
            Xóa hồ sơ khách hàng này
          </Button>
        </div>
      )}

      {/* TAB 2: PACKAGES & SESSIONS */}
      {tab === 'packages' && (
        <div className="space-y-3">
          <Button block onClick={openAddPackage} leftIcon={<Plus className="w-4 h-4" />}>
            Thêm gói dịch vụ mới
          </Button>

          {custTreatmentPackages.length === 0 ? (
            <EmptyState
              icon={<Sparkles className="w-6 h-6" />}
              title="Chưa có gói dịch vụ"
              description="Thêm gói liệu trình để theo dõi số buổi và chu kỳ nhắc lịch."
            />
          ) : (
            custTreatmentPackages.map((pkg) => {
              const remaining = Math.max(0, pkg.totalSessions - pkg.usedSessions);
              const isLow = pkg.status === 'active' && remaining <= 2 && remaining > 0;
              const isOverdue =
                pkg.status === 'active' && pkg.nextDueDate && pkg.nextDueDate < today;
              const expiryDays = pkg.expiresAt ? diffDaysFromToday(pkg.expiresAt) : null;
              const isExpired = expiryDays !== null && expiryDays < 0;
              const isExpiringSoon = expiryDays !== null && expiryDays >= 0 && expiryDays <= 30;

              return (
                <Card key={pkg.id} className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-xs font-medium text-spa-rose-deep">
                        {CATEGORY_LABELS[pkg.category]} • Chu kỳ {pkg.cycleDays} ngày
                      </span>
                      <h4 className="text-sm font-bold text-spa-plum break-words">{pkg.serviceName}</h4>
                    </div>
                    {pkg.status === 'completed' ? (
                      <Badge variant="success">Hoàn thành</Badge>
                    ) : pkg.status === 'paused' ? (
                      <Badge variant="neutral">Bảo lưu</Badge>
                    ) : isLow ? (
                      <Badge variant="warning">Còn {remaining} buổi</Badge>
                    ) : (
                      <Badge variant="rose">Đang chạy</Badge>
                    )}
                  </div>

                  {/* Session count + ProgressBar + SessionDots */}
                  <div className="space-y-2 p-3 rounded-xl bg-spa-cream border border-spa-border">
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs">
                      <span className="font-bold text-spa-plum">
                        Còn {remaining}/{pkg.totalSessions} buổi
                      </span>
                      <span className="text-spa-muted">Đã dùng {pkg.usedSessions} buổi</span>
                    </div>
                    <ProgressBar
                      value={pkg.usedSessions}
                      max={pkg.totalSessions}
                      colorClass={isLow ? 'bg-amber-500' : 'bg-spa-rose'}
                    />
                    <SessionDots total={pkg.totalSessions} used={pkg.usedSessions} />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 text-spa-muted">
                      Buổi tiếp theo:{' '}
                      <strong className={isOverdue ? 'text-red-600' : 'text-spa-plum'}>
                        {pkg.status === 'paused'
                          ? `Đang bảo lưu${pkg.pausedAt ? ` từ ${formatDateVN(pkg.pausedAt)}` : ''}`
                          : pkg.nextDueDate
                            ? formatDateVN(pkg.nextDueDate)
                            : 'Đã xong'}
                      </strong>
                      {pkg.expiresAt && (
                        <span
                          className={`block text-xs ${
                            isExpired
                              ? 'text-red-600 font-semibold'
                              : isExpiringSoon
                                ? 'text-amber-700 font-semibold'
                                : 'text-spa-muted'
                          }`}
                        >
                          HSD: {formatDateVN(pkg.expiresAt)}
                          {isExpired
                            ? ' (Đã hết hạn)'
                            : isExpiringSoon
                              ? ` (Còn ${expiryDays} ngày)`
                              : ''}
                        </span>
                      )}
                    </div>
                    {pkg.status === 'active' && remaining > 0 && (
                      <Button
                        size="sm"
                        onClick={() => handleOpenCheckin(pkg)}
                        leftIcon={<CheckCircle2 className="w-4 h-4" />}
                      >
                        Check-in 1 buổi
                      </Button>
                    )}
                  </div>

                  {/* Package Actions Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-spa-border/70">
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setCareCardPkg(pkg)}
                        leftIcon={<Share2 className="w-4 h-4 text-sky-600" />}
                      >
                        Phiếu Zalo
                      </Button>
                      {pkg.status !== 'completed' && (
                        <Button
                          size="sm"
                          variant="outline"
                          loading={busyPkgId === pkg.id}
                          onClick={() => handleTogglePausePackage(pkg)}
                          leftIcon={
                            pkg.status === 'paused' ? (
                              <PlayCircle className="w-4 h-4 text-emerald-600" />
                            ) : (
                              <PauseCircle className="w-4 h-4 text-amber-600" />
                            )
                          }
                        >
                          {pkg.status === 'paused' ? 'Mở lại' : 'Bảo lưu'}
                        </Button>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <IconButton
                        label="Sửa gói"
                        onClick={() => {
                          setEditingPkg(pkg);
                          setShowAddPackage(true);
                        }}
                      >
                        <Edit3 className="w-4 h-4" />
                      </IconButton>
                      <IconButton
                        label="Xóa gói"
                        variant="danger"
                        onClick={() => handleDeletePackage(pkg)}
                      >
                        <Trash2 className="w-4 h-4" />
                      </IconButton>
                    </div>
                  </div>
                </Card>
              );
            })
          )}

          {custLogs.length > 0 && (
            <Card className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-spa-muted">
                Lịch sử các buổi đã làm ({custLogs.length})
              </h3>
              <div className="space-y-2">
                {custLogs.map((log) => {
                  const logPkg = pkgById.get(log.packageId);
                  const canUndo = isLatestLogOfPackage(log);
                  return (
                    <div
                      key={log.id}
                      className="p-2.5 rounded-xl bg-spa-cream/70 border border-spa-border text-xs flex items-start gap-2"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="font-semibold text-spa-plum">
                          Buổi #{log.sessionNumber} • {formatDateVN(log.date)}
                        </p>
                        <p className="text-spa-rose-deep font-medium truncate">
                          {logPkg?.serviceName || 'Gói đã xóa'}
                        </p>
                        {log.technicianName && (
                          <p className="text-spa-muted truncate">KTV: {log.technicianName}</p>
                        )}
                        {log.skinStatusNote && (
                          <p className="text-spa-muted break-words">{log.skinStatusNote}</p>
                        )}
                      </div>
                      {canUndo && (
                        <IconButton
                          label={`Hoàn tác buổi #${log.sessionNumber}`}
                          variant="ghost"
                          onClick={() => handleUndoLog(log)}
                        >
                          <Undo2 className="w-4 h-4" />
                        </IconButton>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* TAB 3: PAYMENTS & DEBT */}
      {tab === 'payments' && (
        <div className="space-y-3">
          <Card className="space-y-3">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2 rounded-xl bg-spa-cream min-w-0">
                <p className="text-xs text-spa-muted">Tổng giá trị</p>
                <p className="text-xs font-bold text-spa-plum mt-0.5 break-words">
                  {formatVND(financialSummary.total)}
                </p>
              </div>
              <div className="p-2 rounded-xl bg-emerald-50 min-w-0">
                <p className="text-xs text-emerald-700">Đã trả</p>
                <p className="text-xs font-bold text-emerald-700 mt-0.5 break-words">
                  {formatVND(financialSummary.paid)}
                </p>
              </div>
              <div className="p-2 rounded-xl bg-red-50 min-w-0">
                <p className="text-xs text-red-700">Còn nợ</p>
                <p className="text-xs font-bold text-red-600 mt-0.5 break-words">
                  {formatVND(financialSummary.debt)}
                </p>
              </div>
            </div>
            <ProgressBar
              value={financialSummary.paid}
              max={financialSummary.total}
              colorClass="bg-emerald-500"
              bgClass="bg-red-200"
            />
            {financialSummary.debt > 0 && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <Button
                  variant="outline"
                  onClick={() => handleZaloDebtReminder()}
                  leftIcon={<MessageCircle className="w-4 h-4 text-sky-600" />}
                >
                  Nhắc nợ Zalo
                </Button>
                <Button
                  variant="success"
                  onClick={handleCollectDebtNow}
                  leftIcon={<CreditCard className="w-4 h-4" />}
                >
                  Thu nợ ngay
                </Button>
              </div>
            )}
          </Card>

          <Button
            block
            variant="secondary"
            onClick={() => setShowCreateDebt(true)}
            leftIcon={<Plus className="w-4 h-4 text-red-600" />}
          >
            Ghi công nợ mới cho khách
          </Button>

          {custPackages.length === 0 ? (
            <EmptyState
              icon={<CreditCard className="w-6 h-6" />}
              title="Chưa có gói dịch vụ nào"
              description="Thêm gói dịch vụ để theo dõi thanh toán và công nợ của khách."
              action={
                <Button onClick={openAddPackage} leftIcon={<Plus className="w-4 h-4" />}>
                  Thêm gói dịch vụ
                </Button>
              }
            />
          ) : (
            [...custPackages]
              .sort(
                (a, b) =>
                  Math.max(0, b.totalPrice - b.paidAmount) - Math.max(0, a.totalPrice - a.paidAmount)
              )
              .map((pkg) => {
                const debt = Math.max(0, pkg.totalPrice - pkg.paidAmount);
                return (
                  <Card key={pkg.id} className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold text-spa-plum truncate">{pkg.serviceName}</h4>
                        <p className="text-xs text-spa-muted">Mua ngày {formatDateVN(pkg.purchasedAt)}</p>
                      </div>
                      {debt === 0 ? (
                        <Badge variant="success">Đã tất toán</Badge>
                      ) : (
                        <Badge variant="danger">Nợ {formatShortVND(debt)}</Badge>
                      )}
                    </div>

                    <ProgressBar
                      value={pkg.paidAmount}
                      max={pkg.totalPrice}
                      colorClass="bg-emerald-500"
                      bgClass="bg-red-200"
                    />

                    <p className="text-xs text-spa-muted">
                      Đã trả: <strong className="text-emerald-700">{formatVND(pkg.paidAmount)}</strong> /{' '}
                      {formatVND(pkg.totalPrice)}
                      {debt > 0 && (
                        <>
                          {' '}• Còn nợ <strong className="text-red-600">{formatVND(debt)}</strong>
                        </>
                      )}
                    </p>

                    {debt > 0 && (
                      <div className="flex flex-wrap gap-2 pt-2 border-t border-spa-border/70">
                        <Button
                          size="sm"
                          variant="success"
                          onClick={() => openPayment(pkg)}
                          leftIcon={<CreditCard className="w-4 h-4" />}
                        >
                          Thu tiền
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openPayment(pkg, 'Tất toán công nợ')}
                          leftIcon={<CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                        >
                          Tất toán
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleZaloDebtReminder(pkg)}
                          leftIcon={<MessageCircle className="w-4 h-4 text-sky-600" />}
                        >
                          Nhắc Zalo
                        </Button>
                      </div>
                    )}
                  </Card>
                );
              })
          )}

          {custPayments.length > 0 && (
            <Card className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-spa-muted">
                Lịch sử thu tiền ({custPayments.length})
              </h3>
              <div className="space-y-2">
                {custPayments.map((pay) => (
                  <div
                    key={pay.id}
                    className="flex items-center gap-2 p-2.5 rounded-xl bg-spa-cream/70 border border-spa-border text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-spa-plum">
                        +{formatVND(pay.amount)}{' '}
                        <span className="font-normal text-spa-muted">
                          ({pay.method === 'transfer' ? 'Chuyển khoản' : 'Tiền mặt'})
                        </span>
                      </p>
                      <p className="text-xs text-spa-muted truncate">
                        {formatDateVN(pay.paidAt)} •{' '}
                        {pay.type && pay.type !== 'package'
                          ? `${PAYMENT_TYPE_LABELS[pay.type]}: ${pay.itemName || ''}`
                          : pay.note || pay.itemName || 'Thanh toán gói'}
                      </p>
                    </div>
                    <IconButton
                      label="Xóa khoản thu"
                      variant="ghost"
                      className="hover:text-red-600"
                      onClick={() => handleDeletePayment(pay)}
                    >
                      <Trash2 className="w-4 h-4" />
                    </IconButton>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      <CustomerFormModal
        open={showEditCustomer}
        onClose={() => setShowEditCustomer(false)}
        initial={customer}
        existingCustomers={customers}
        onSave={async (updated) => {
          await editCustomer(customer, updated);
          showToast('Đã cập nhật hồ sơ khách hàng', 'success');
        }}
      />

      <PackageFormModal
        open={showAddPackage}
        onClose={() => {
          setShowAddPackage(false);
          setEditingPkg(null);
        }}
        customerId={customer.id}
        services={services}
        technicians={settings.technicians}
        initial={editingPkg}
        onSave={async (pkg, initialPayment, initialSession) => {
          await savePackage(pkg, initialPayment, initialSession);
          showToast(editingPkg ? 'Đã cập nhật gói dịch vụ' : 'Đã thêm gói dịch vụ mới', 'success');
        }}
      />

      <CheckinModal
        open={Boolean(checkinPkg)}
        onClose={() => setCheckinPkg(null)}
        pkg={checkinPkg}
        technicians={settings.technicians}
        onConfirm={async (input) => {
          const { photos: added } = await checkinSession(input);
          if (photosLoaded && added.length) {
            setPhotos(prev => [...added, ...prev].sort((a, b) => b.takenAt.localeCompare(a.takenAt)));
          }
          showToast('Đã check-in trừ 1 buổi thành công', 'success');
        }}
      />

      <PaymentModal
        open={Boolean(paymentPkg)}
        onClose={() => {
          setPaymentPkg(null);
          setPaymentNote(undefined);
        }}
        pkg={paymentPkg}
        customerName={customer.fullName}
        defaultNote={paymentNote}
        onConfirm={async (input) => {
          await recordPayment(input);
          showToast('Đã ghi nhận thanh toán', 'success');
        }}
      />

      {/* L7: chọn gói cần thu khi khách nợ nhiều gói */}
      <Modal open={showDebtPicker} onClose={() => setShowDebtPicker(false)} title="Chọn gói cần thu nợ">
        <div className="space-y-2">
          {indebtedPackages.map((pkg) => {
            const debt = Math.max(0, pkg.totalPrice - pkg.paidAmount);
            return (
              <button
                key={pkg.id}
                type="button"
                onClick={() => {
                  setShowDebtPicker(false);
                  openPayment(pkg);
                }}
                className="w-full min-h-[56px] p-3 rounded-xl border border-spa-border bg-white hover:bg-spa-cream flex items-center gap-3 text-left transition"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-spa-plum truncate">{pkg.serviceName}</p>
                  <p className="text-xs text-spa-muted">
                    Đã trả {formatVND(pkg.paidAmount)} / {formatVND(pkg.totalPrice)}
                  </p>
                </div>
                <span className="text-sm font-bold text-red-600 shrink-0">{formatShortVND(debt)}</span>
                <ChevronRight className="w-4 h-4 text-spa-muted shrink-0" />
              </button>
            );
          })}
        </div>
      </Modal>

      <PhotoCompareModal
        open={showCompare}
        onClose={() => setShowCompare(false)}
        photos={photos}
        customerName={customer.fullName}
      />

      <CareCardModal
        open={Boolean(careCardPkg)}
        onClose={() => setCareCardPkg(null)}
        spaName={settings.spaName}
        spaPhone={settings.spaPhone}
        spaAddress={settings.spaAddress}
        customer={customer}
        pkg={careCardPkg ? pkgById.get(careCardPkg.id) || careCardPkg : null}
      />

      <Modal
        open={Boolean(previewPhoto)}
        onClose={() => setPreviewPhoto(null)}
        busy={photoBusy}
        confirmCloseMessage={photoChanged ? "Bỏ thay đổi nhãn và chú thích ảnh?" : undefined}
        title={previewPhoto ? `Ảnh • ${formatDateVN(previewPhoto.takenAt)}` : 'Ảnh tình trạng da'}
      >
        {previewPhoto && (
          <div className="space-y-3">
            <img
              src={previewPhoto.dataUrl}
              alt={previewPhoto.caption || 'Ảnh tình trạng da'}
              className="w-full max-h-[55vh] object-contain rounded-2xl bg-spa-cream border border-spa-border"
            />
            <Input
              aria-label="Chú thích ảnh"
              placeholder="Chú thích ảnh"
              value={previewPhoto.caption ?? ''}
              disabled={photoBusy}
              onChange={e => setPreviewPhoto({ ...previewPhoto, caption: e.target.value })}
            />
            <Segmented
              ariaLabel="Nhãn ảnh"
              value={(previewPhoto.tag || 'progress') as PhotoTag}
              onChange={t => !photoBusy && setPreviewPhoto({ ...previewPhoto, tag: t })}
              options={(['before', 'progress', 'after'] as const).map((t) => ({
                value: t,
                label: PHOTO_TAG_LABELS[t],
              }))}
            />
            <Button block disabled={!photoChanged || photoBusy} onClick={() => handleSavePhotoDetails(previewPhoto)}>
              Lưu thay đổi
            </Button>
            <Button
              variant="danger"
              block
              disabled={photoBusy}
              onClick={() => handleDeletePhoto(previewPhoto)}
              leftIcon={<Trash2 className="w-4 h-4" />}
            >
              Xóa ảnh này
            </Button>
          </div>
        )}
      </Modal>
      <CreateDebtModal
        open={showCreateDebt}
        onClose={() => setShowCreateDebt(false)}
        defaultCustomerId={customer.id}
      />
    </MobileShell>
  );
}
