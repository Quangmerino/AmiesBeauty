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
} from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { ProgressBar } from '../components/ui/ProgressBar';
import { SessionDots } from '../components/ui/SessionDots';
import { EmptyState } from '../components/ui/EmptyState';
import { CustomerFormModal } from '../components/customer/CustomerFormModal';
import { PackageFormModal } from '../components/customer/PackageFormModal';
import { CheckinModal } from '../components/customer/CheckinModal';
import { PaymentModal } from '../components/customer/PaymentModal';
import { PhotoCompareModal } from '../components/customer/PhotoCompareModal';
import { CareCardModal } from '../components/customer/CareCardModal';
import { useToast } from '../components/ui/Toast';
import { useApp } from '../store/AppContext';
import type { CustomerPackage, CustomerPhoto, PaymentRecord, SessionLog } from '../types/models';
import {
  CATEGORY_LABELS,
  CUSTOMER_SERVICE_GROUP_MAP,
  CUSTOMER_SOURCE_LABELS,
  PAYMENT_TYPE_LABELS,
  PHOTO_TAG_LABELS,
  diffDaysFromToday,
  formatDateVN,
  formatShortVND,
  formatVND,
  generateId,
  getEffectiveCustomerServices,
  todayISO,
} from '../utils/format';
import { compressImageFile } from '../utils/image';
import { getFriendlyErrorMessage } from '../utils/errors';
import { openZaloWithDebtReminder, openZaloWithReminder } from '../services/zaloService';

type DetailTab = 'profile' | 'packages' | 'payments';

export function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const {
    settings,
    services,
    customers,
    packages,
    sessionLogs,
    payments,
    loadCustomerHistory,
    saveCustomer,
    deleteCustomer,
    listCustomerPhotos,
    saveCustomerPhoto,
    deleteCustomerPhoto,
    savePackage,
    deletePackage,
    checkinSession,
    undoSessionLog,
    recordPayment,
    deletePayment,
  } = useApp();

  const initialTabParam = searchParams.get('tab');
  const [tab, setTab] = useState<DetailTab>(
    initialTabParam === 'packages' || initialTabParam === 'payments'
      ? initialTabParam
      : 'profile'
  );
  const [settlingPkgId, setSettlingPkgId] = useState<string | null>(null);
  const [showEditCustomer, setShowEditCustomer] = useState(false);
  const [showAddPackage, setShowAddPackage] = useState(false);
  const [editingPkg, setEditingPkg] = useState<CustomerPackage | null>(null);
  const [checkinPkg, setCheckinPkg] = useState<CustomerPackage | null>(null);
  const [paymentPkg, setPaymentPkg] = useState<CustomerPackage | null>(null);
  const [careCardPkg, setCareCardPkg] = useState<CustomerPackage | null>(null);
  const [showCompare, setShowCompare] = useState(false);
  const [previewPhoto, setPreviewPhoto] = useState<CustomerPhoto | null>(null);
  const [photos, setPhotos] = useState<CustomerPhoto[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const customer = useMemo(() => customers.find((c) => c.id === id), [customers, id]);

  const reloadPhotos = async (customerId: string) => {
    const res = await listCustomerPhotos(customerId);
    setPhotos(res);
  };

  useEffect(() => {
    if (!id) return;
    let active = true;
    loadCustomerHistory(id);
    listCustomerPhotos(id).then((res) => {
      if (active) setPhotos(res);
    });
    return () => {
      active = false;
    };
  }, [id, listCustomerPhotos, loadCustomerHistory]);

  const custPackages = useMemo(
    () => packages.filter((p) => p.customerId === id),
    [packages, id]
  );

  const custLogs = useMemo(
    () => sessionLogs.filter((l) => l.customerId === id),
    [sessionLogs, id]
  );

  const custPayments = useMemo(
    () => payments.filter((p) => p.customerId === id),
    [payments, id]
  );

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
          action={
            <button
              type="button"
              onClick={() => navigate('/customers')}
              className="px-4 py-2 rounded-xl bg-spa-rose text-white text-xs font-semibold"
            >
              Quay lại danh sách
            </button>
          }
        />
      </MobileShell>
    );
  }

  const customerServices = getEffectiveCustomerServices(customer);
  const isOnlySkincare =
    customerServices.length === 1 && customerServices[0] === 'skincare';
  const indebtedPackages = custPackages.filter((p) => p.totalPrice - p.paidAmount > 0);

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
    const copied = await openZaloWithDebtReminder({
      spaName: settings.spaName,
      customerName: customer.fullName,
      phone: customer.phone,
      totalDebt: total,
      items,
    });
    if (copied) {
      showToast('Đã copy tin nhắn đối chiếu công nợ & mở Zalo');
    }
  };

  const handleQuickSettlePackage = async (pkg: CustomerPackage) => {
    const debt = Math.max(0, pkg.totalPrice - pkg.paidAmount);
    if (debt <= 0) return;
    if (
      !window.confirm(
        `Xác nhận tất toán đủ ${formatVND(debt)} cho gói "${pkg.serviceName}" (Chuyển khoản, ngày hôm nay)?`
      )
    ) {
      return;
    }
    setSettlingPkgId(pkg.id);
    try {
      await recordPayment({
        pkg,
        amount: debt,
        method: 'transfer',
        paidAt: todayISO(),
        note: 'Tất toán công nợ',
      });
      showToast('Đã tất toán công nợ thành công');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSettlingPkgId(null);
    }
  };

  const handleZalo = async () => {
    const firstActive = custPackages.find((p) => p.status === 'active');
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
    if (copied) {
      showToast('Đã copy tin nhắn nhắc lịch & mở Zalo');
    }
  };

  const handleDeleteCustomer = async () => {
    if (
      !window.confirm(
        `Xóa hồ sơ khách hàng ${customer.fullName}? Toàn bộ gói dịch vụ, lịch sử buổi làm và thanh toán của khách này cũng sẽ bị xóa.`
      )
    ) {
      return;
    }
    try {
      await deleteCustomer(customer.id);
      showToast('Đã xóa hồ sơ khách hàng', 'info');
      navigate('/customers');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleTogglePausePackage = async (pkg: CustomerPackage) => {
    const nextStatus = pkg.status === 'paused' ? 'active' : 'paused';
    try {
      await savePackage({ ...pkg, status: nextStatus });
      showToast(
        nextStatus === 'paused' ? 'Đã bảo lưu (tạm dừng) gói' : 'Đã kích hoạt lại gói'
      );
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleDeletePackage = async (pkg: CustomerPackage) => {
    if (
      !window.confirm(
        `Xóa gói "${pkg.serviceName}"? Lịch sử buổi làm và phiếu thu của gói này cũng sẽ bị xóa.`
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
    if (!window.confirm(`Hoàn tác buổi #${log.sessionNumber} (${formatDateVN(log.date)})?`)) {
      return;
    }
    try {
      await undoSessionLog(log);
      showToast('Đã hoàn tác buổi check-in', 'info');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleDeletePayment = async (pay: PaymentRecord) => {
    if (
      !window.confirm(
        `Xóa khoản thu ${formatVND(pay.amount)} ngày ${formatDateVN(pay.paidAt)}?`
      )
    ) {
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
    try {
      const added: CustomerPhoto[] = [];
      for (const file of files) {
        const dataUrl = await compressImageFile(file);
        const photo: CustomerPhoto = {
          id: generateId('photo'),
          dataUrl,
          takenAt: todayISO(),
          tag: photos.length === 0 ? 'before' : 'progress',
        };
        await saveCustomerPhoto(customer.id, photo);
        added.push(photo);
      }
      setPhotos((prev) => [...added, ...prev]);
      showToast(`Đã thêm ${added.length} ảnh tình trạng da`);
    } catch {
      showToast('Không thể tải ảnh lên', 'error');
    } finally {
      setUploadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const handleUpdatePhotoTag = async (
    photo: CustomerPhoto,
    tag: 'before' | 'after' | 'progress'
  ) => {
    const updated: CustomerPhoto = { ...photo, tag };
    await saveCustomerPhoto(customer.id, updated);
    setPhotos((prev) => prev.map((p) => (p.id === photo.id ? updated : p)));
    setPreviewPhoto(updated);
    showToast(`Đã gắn nhãn: ${PHOTO_TAG_LABELS[tag]}`);
  };

  const handleDeletePhoto = async (photoId: string) => {
    await deleteCustomerPhoto(customer.id, photoId);
    setPhotos((prev) => prev.filter((p) => p.id !== photoId));
    setPreviewPhoto(null);
    showToast('Đã xóa ảnh', 'info');
  };

  return (
    <MobileShell
      title={customer.fullName}
      subtitle={customer.phone}
      rightAction={
        <button
          type="button"
          onClick={() => navigate('/customers')}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-spa-border text-xs font-medium text-spa-plum"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Danh sách</span>
        </button>
      }
    >
      {/* Quick Contact Bar */}
      <Card className="grid grid-cols-4 gap-1.5">
        <a
          href={`tel:${customer.phone}`}
          className="py-2 rounded-xl bg-emerald-50 text-emerald-700 text-[11px] font-semibold border border-emerald-200 flex flex-col items-center justify-center gap-0.5"
        >
          <Phone className="w-3.5 h-3.5" />
          <span>Gọi</span>
        </a>
        <button
          type="button"
          onClick={handleZalo}
          className="py-2 rounded-xl bg-sky-50 text-sky-700 text-[11px] font-semibold border border-sky-200 flex flex-col items-center justify-center gap-0.5"
        >
          <MessageCircle className="w-3.5 h-3.5" />
          <span>Zalo</span>
        </button>
        <button
          type="button"
          onClick={() => navigate(`/bookings?customerId=${customer.id}&new=1`)}
          className="py-2 rounded-xl bg-amber-50 text-amber-800 text-[11px] font-semibold border border-amber-200 flex flex-col items-center justify-center gap-0.5"
        >
          <CalendarPlus className="w-3.5 h-3.5" />
          <span>Hẹn lịch</span>
        </button>
        <button
          type="button"
          onClick={() => setShowEditCustomer(true)}
          className="py-2 rounded-xl bg-spa-rose-soft text-spa-rose-deep text-[11px] font-semibold flex flex-col items-center justify-center gap-0.5"
        >
          <Edit3 className="w-3.5 h-3.5" />
          <span>Sửa HS</span>
        </button>
      </Card>

      {/* Sub-tabs */}
      <div className="grid grid-cols-3 gap-1.5 p-1 bg-white border border-spa-border rounded-2xl">
        {[
          { key: 'profile', label: 'Hồ sơ & DV' },
          { key: 'packages', label: `Gói (${custPackages.length})` },
          {
            key: 'payments',
            label:
              financialSummary.debt > 0
                ? `Nợ ${formatShortVND(financialSummary.debt)}`
                : 'Công nợ',
          },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key as DetailTab)}
            className={`py-2 px-2 rounded-xl text-xs font-semibold transition-colors truncate ${
              tab === t.key
                ? 'bg-spa-rose text-white shadow-sm'
                : t.key === 'payments' && financialSummary.debt > 0
                  ? 'text-red-600 hover:bg-red-50'
                  : 'text-spa-muted hover:text-spa-plum'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: PROFILE & SERVICES */}
      {tab === 'profile' && (
        <div className="space-y-3">
          {customer.allergies && (
            <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-red-700">
                  Cảnh báo dị ứng / Chống chỉ định
                </p>
                <p className="text-xs text-red-600 mt-0.5">{customer.allergies}</p>
              </div>
            </div>
          )}

          <Card className="space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-xs font-bold uppercase tracking-wider text-spa-muted">
                Dịch vụ & Tag khách hàng
              </h3>
              <div className="flex items-center gap-1.5">
                {customer.source && (
                  <Badge variant="neutral">
                    {CUSTOMER_SOURCE_LABELS[customer.source]}
                  </Badge>
                )}
                {customer.birthday && (
                  <span className="text-xs text-spa-muted">
                    SN: {formatDateVN(customer.birthday)}
                  </span>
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
              <div className="flex flex-wrap gap-1.5 pt-1 border-t border-spa-border/60">
                {customer.skinConditions.map((tag) => (
                  <Badge key={tag} variant="default">
                    {tag}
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
                    <p className="text-xs text-spa-muted leading-relaxed">
                      {customer.pathologyNotes || 'Chưa có ghi chú.'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-spa-plum mb-1">
                      {cfg.fields.preferenceLabel}
                    </p>
                    <p className="text-xs text-spa-muted leading-relaxed">
                      {customer.treatmentProtocol || 'Chưa cập nhật phác đồ.'}
                    </p>
                  </div>
                  {customer.homecareNotes && (
                    <div>
                      <p className="text-xs font-semibold text-spa-plum mb-1">
                        {cfg.fields.productOrSpecLabel}
                      </p>
                      <p className="text-xs text-spa-muted leading-relaxed">
                        {customer.homecareNotes}
                      </p>
                    </div>
                  )}
                  {customer.deviceSettings && (
                    <div className="p-2.5 rounded-xl bg-spa-cream border border-spa-border">
                      <p className="text-[11px] font-semibold text-spa-rose-deep">
                        {cfg.fields.extraSpecLabel}
                      </p>
                      <p className="text-xs text-spa-plum mt-0.5">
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
                {!detail?.conditionNote &&
                !detail?.preferenceNote &&
                !detail?.productOrSpec ? (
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
                        <p className="text-xs text-spa-muted leading-relaxed">
                          {detail.conditionNote}
                        </p>
                      </div>
                    )}
                    {detail?.preferenceNote && (
                      <div>
                        <p className="text-xs font-semibold text-spa-plum mb-1">
                          {cfg.fields.preferenceLabel}
                        </p>
                        <p className="text-xs text-spa-muted leading-relaxed">
                          {detail.preferenceNote}
                        </p>
                      </div>
                    )}
                    {detail?.productOrSpec && (
                      <div className="p-2.5 rounded-xl bg-spa-cream border border-spa-border">
                        <p className="text-[11px] font-semibold text-spa-rose-deep">
                          {cfg.fields.productOrSpecLabel}
                        </p>
                        <p className="text-xs text-spa-plum mt-0.5">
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
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-spa-muted">
                {isOnlySkincare ? `Hình ảnh da (${photos.length})` : `Hình ảnh hồ sơ (${photos.length})`}
              </h3>
              <div className="flex items-center gap-1.5">
                {photos.length >= 2 && (
                  <button
                    type="button"
                    onClick={() => setShowCompare(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-spa-cream border border-spa-border text-spa-plum text-xs font-semibold"
                  >
                    <Columns2 className="w-3.5 h-3.5" />
                    <span>So sánh</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  disabled={uploadingPhoto}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-spa-rose-soft text-spa-rose-deep text-xs font-semibold"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{uploadingPhoto ? 'Đang tải...' : '+ Thêm ảnh'}</span>
                </button>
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
                    className="relative rounded-xl overflow-hidden border border-spa-border bg-spa-cream aspect-square group"
                  >
                    <img
                      src={photo.dataUrl}
                      alt={photo.caption || 'Ảnh tình trạng da'}
                      className="w-full h-full object-cover"
                    />
                    {photo.tag && (
                      <span
                        className={`absolute top-1 left-1 px-1.5 py-0.5 rounded text-[9px] font-semibold text-white ${
                          photo.tag === 'before'
                            ? 'bg-amber-600/85'
                            : photo.tag === 'after'
                              ? 'bg-emerald-600/85'
                              : 'bg-spa-rose-deep/85'
                        }`}
                      >
                        {photo.tag === 'before'
                          ? 'Trước'
                          : photo.tag === 'after'
                            ? 'Sau'
                            : 'Tiến độ'}
                      </span>
                    )}
                    <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/55 text-[10px] text-white">
                      {formatDateVN(photo.takenAt)}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="py-5 text-center rounded-xl border border-dashed border-spa-border bg-spa-cream/40">
                <ImageIcon className="w-6 h-6 text-spa-muted mx-auto mb-1 opacity-60" />
                <p className="text-xs text-spa-muted">
                  Chưa có ảnh tình trạng da. Bấm "+ Thêm ảnh" để lưu ảnh trước/sau điều trị.
                </p>
              </div>
            )}
          </Card>

          <button
            type="button"
            onClick={handleDeleteCustomer}
            className="w-full py-2.5 rounded-2xl border border-red-200 text-red-600 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-red-50 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Xóa hồ sơ khách hàng này</span>
          </button>
        </div>
      )}

      {/* TAB 2: PACKAGES & SESSIONS */}
      {tab === 'packages' && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => {
              setEditingPkg(null);
              setShowAddPackage(true);
            }}
            className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-spa-rose to-spa-rose-deep text-white text-xs font-semibold shadow-soft flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm gói dịch vụ mới</span>
          </button>

          {custPackages.length === 0 ? (
            <EmptyState
              icon={<Sparkles className="w-6 h-6" />}
              title="Chưa có gói dịch vụ"
              description="Thêm gói liệu trình để theo dõi số buổi và chu kỳ nhắc lịch."
            />
          ) : (
            custPackages.map((pkg) => {
              const remaining = Math.max(0, pkg.totalSessions - pkg.usedSessions);
              const isLow = pkg.status === 'active' && remaining <= 2 && remaining > 0;
              const isOverdue =
                pkg.status === 'active' &&
                pkg.nextDueDate &&
                diffDaysFromToday(pkg.nextDueDate) < 0;
              const expiryDays = pkg.expiresAt ? diffDaysFromToday(pkg.expiresAt) : null;
              const isExpired = expiryDays !== null && expiryDays < 0;
              const isExpiringSoon =
                expiryDays !== null && expiryDays >= 0 && expiryDays <= 30;

              return (
                <Card key={pkg.id} className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[11px] font-medium text-spa-rose-deep">
                        {CATEGORY_LABELS[pkg.category]} • Chu kỳ {pkg.cycleDays} ngày
                      </span>
                      <h4 className="text-sm font-bold text-spa-plum">
                        {pkg.serviceName}
                      </h4>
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
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-spa-plum">
                        Còn {remaining}/{pkg.totalSessions} buổi
                      </span>
                      <span className="text-spa-muted">
                        Đã dùng {pkg.usedSessions} buổi
                      </span>
                    </div>
                    <ProgressBar
                      value={pkg.usedSessions}
                      max={pkg.totalSessions}
                      colorClass={isLow ? 'bg-amber-500' : 'bg-spa-rose'}
                    />
                    <SessionDots total={pkg.totalSessions} used={pkg.usedSessions} />
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="text-spa-muted">
                      Buổi tiếp theo:{' '}
                      <strong className={isOverdue ? 'text-red-600' : 'text-spa-plum'}>
                        {pkg.status === 'paused'
                          ? 'Đang bảo lưu'
                          : pkg.nextDueDate
                            ? formatDateVN(pkg.nextDueDate)
                            : 'Đã xong'}
                      </strong>
                      {pkg.expiresAt && (
                        <span
                          className={`block text-[11px] ${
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
                    </span>
                    {pkg.status === 'active' && remaining > 0 && (
                      <button
                        type="button"
                        onClick={() => setCheckinPkg(pkg)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-spa-rose text-white text-xs font-semibold shadow-sm"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>+ Check-in 1 buổi</span>
                      </button>
                    )}
                  </div>

                  {/* Package Actions Bar */}
                  <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-spa-border/70">
                    <button
                      type="button"
                      onClick={() => setCareCardPkg(pkg)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 text-sky-700 border border-sky-200 text-[11px] font-semibold"
                    >
                      <Share2 className="w-3 h-3" />
                      <span>Phiếu Zalo</span>
                    </button>
                    <div className="flex items-center gap-1">
                      {pkg.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => handleTogglePausePackage(pkg)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-spa-cream border border-spa-border text-spa-muted text-[11px] font-medium"
                          title={pkg.status === 'paused' ? 'Tiếp tục gói' : 'Bảo lưu gói'}
                        >
                          {pkg.status === 'paused' ? (
                            <>
                              <PlayCircle className="w-3 h-3 text-emerald-600" />
                              <span>Mở lại</span>
                            </>
                          ) : (
                            <>
                              <PauseCircle className="w-3 h-3 text-amber-600" />
                              <span>Bảo lưu</span>
                            </>
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPkg(pkg);
                          setShowAddPackage(true);
                        }}
                        className="p-1.5 rounded-lg bg-spa-cream border border-spa-border text-spa-plum"
                        aria-label="Sửa gói"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePackage(pkg)}
                        className="p-1.5 rounded-lg bg-red-50 border border-red-200 text-red-600"
                        aria-label="Xóa gói"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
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
                {custLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-2.5 rounded-xl bg-spa-cream/70 border border-spa-border text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-spa-plum">
                        Buổi #{log.sessionNumber} • {formatDateVN(log.date)}
                      </span>
                      <div className="flex items-center gap-2">
                        {log.technicianName && (
                          <span className="text-spa-muted">{log.technicianName}</span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleUndoLog(log)}
                          className="p-1 rounded-lg text-spa-muted hover:text-red-600 hover:bg-red-50"
                          title="Hoàn tác buổi này"
                        >
                          <Undo2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-spa-muted">{log.skinStatusNote}</p>
                  </div>
                ))}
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
              <div className="p-2 rounded-xl bg-spa-cream">
                <p className="text-[11px] text-spa-muted">Tổng giá trị</p>
                <p className="text-xs font-bold text-spa-plum mt-0.5">
                  {formatVND(financialSummary.total)}
                </p>
              </div>
              <div className="p-2 rounded-xl bg-emerald-50">
                <p className="text-[11px] text-emerald-700">Đã trả</p>
                <p className="text-xs font-bold text-emerald-700 mt-0.5">
                  {formatVND(financialSummary.paid)}
                </p>
              </div>
              <div className="p-2 rounded-xl bg-red-50">
                <p className="text-[11px] text-red-700">Còn nợ</p>
                <p className="text-xs font-bold text-red-600 mt-0.5">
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
                <button
                  type="button"
                  onClick={() => handleZaloDebtReminder()}
                  className="py-2 rounded-xl bg-sky-50 text-sky-700 border border-sky-200 text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Nhắc nợ Zalo</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (indebtedPackages[0]) setPaymentPkg(indebtedPackages[0]);
                  }}
                  className="py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>Thu nợ ngay</span>
                </button>
              </div>
            )}
          </Card>

          {custPackages.length === 0 ? (
            <EmptyState
              icon={<CreditCard className="w-6 h-6" />}
              title="Chưa có gói dịch vụ nào"
              description="Thêm gói dịch vụ để theo dõi thanh toán và công nợ của khách."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setEditingPkg(null);
                    setShowAddPackage(true);
                  }}
                  className="px-4 py-2 rounded-xl bg-spa-rose text-white text-xs font-semibold"
                >
                  + Thêm gói dịch vụ
                </button>
              }
            />
          ) : (
            [...custPackages]
              .sort(
                (a, b) =>
                  Math.max(0, b.totalPrice - b.paidAmount) -
                  Math.max(0, a.totalPrice - a.paidAmount)
              )
              .map((pkg) => {
                const debt = Math.max(0, pkg.totalPrice - pkg.paidAmount);
                return (
                  <Card key={pkg.id} className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold text-spa-plum truncate">
                          {pkg.serviceName}
                        </h4>
                        <p className="text-xs text-spa-muted">
                          Mua ngày {formatDateVN(pkg.purchasedAt)}
                        </p>
                      </div>
                      {debt === 0 ? (
                        <Badge variant="success">Đã tất toán</Badge>
                      ) : (
                        <Badge variant="danger">Nợ {formatVND(debt)}</Badge>
                      )}
                    </div>

                    <ProgressBar
                      value={pkg.paidAmount}
                      max={pkg.totalPrice}
                      colorClass="bg-emerald-500"
                      bgClass="bg-red-200"
                    />

                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-spa-muted">
                        Đã trả:{' '}
                        <strong className="text-emerald-700">
                          {formatVND(pkg.paidAmount)}
                        </strong>{' '}
                        / {formatVND(pkg.totalPrice)}
                      </span>
                    </div>

                    {debt > 0 && (
                      <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-spa-border/70">
                        <button
                          type="button"
                          onClick={() => setPaymentPkg(pkg)}
                          className="py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center justify-center gap-1"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>Thu tiền</span>
                        </button>
                        <button
                          type="button"
                          disabled={settlingPkgId === pkg.id}
                          onClick={() => handleQuickSettlePackage(pkg)}
                          className="py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold flex items-center justify-center gap-1 disabled:opacity-60"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{settlingPkgId === pkg.id ? 'Đang lưu...' : 'Tất toán'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleZaloDebtReminder(pkg)}
                          className="py-1.5 rounded-xl bg-sky-50 text-sky-700 border border-sky-200 text-xs font-semibold flex items-center justify-center gap-1"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Nhắc Zalo</span>
                        </button>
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
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-spa-cream/70 border border-spa-border text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-spa-plum">
                        +{formatVND(pay.amount)}{' '}
                        <span className="font-normal text-spa-muted">
                          ({pay.method === 'transfer' ? 'Chuyển khoản' : 'Tiền mặt'})
                        </span>
                      </p>
                      <p className="text-[11px] text-spa-muted truncate">
                        {pay.type && pay.type !== 'package'
                          ? `${PAYMENT_TYPE_LABELS[pay.type]}: ${pay.itemName || ''}`
                          : pay.note || pay.itemName || 'Thanh toán gói'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-spa-muted">{formatDateVN(pay.paidAt)}</span>
                      <button
                        type="button"
                        onClick={() => handleDeletePayment(pay)}
                        className="p-1 rounded-lg text-spa-muted hover:text-red-600 hover:bg-red-50"
                        title="Xóa khoản thu"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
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
        initialPhotos={photos}
        existingCustomers={customers}
        onSave={async (updated) => {
          await saveCustomer(updated);
          if (updated.skinPhotos) {
            setPhotos(updated.skinPhotos);
          } else {
            await reloadPhotos(customer.id);
          }
          showToast('Đã cập nhật hồ sơ khách hàng');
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
          showToast(editingPkg ? 'Đã cập nhật gói dịch vụ' : 'Đã thêm gói dịch vụ mới');
        }}
      />

      <CheckinModal
        open={Boolean(checkinPkg)}
        onClose={() => setCheckinPkg(null)}
        pkg={checkinPkg}
        technicians={settings.technicians}
        onConfirm={async (input) => {
          await checkinSession(input);
          if (input.photos && input.photos.length > 0) {
            await reloadPhotos(customer.id);
          }
          showToast('Đã check-in trừ 1 buổi thành công');
        }}
      />

      <PaymentModal
        open={Boolean(paymentPkg)}
        onClose={() => setPaymentPkg(null)}
        pkg={paymentPkg}
        customerName={customer.fullName}
        onConfirm={async (input) => {
          await recordPayment(input);
          showToast('Đã ghi nhận thanh toán');
        }}
      />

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
        pkg={careCardPkg}
      />

      <Modal
        open={Boolean(previewPhoto)}
        onClose={() => setPreviewPhoto(null)}
        title={
          previewPhoto
            ? `Ảnh da • ${formatDateVN(previewPhoto.takenAt)}`
            : 'Ảnh tình trạng da'
        }
      >
        {previewPhoto && (
          <div className="space-y-3">
            <img
              src={previewPhoto.dataUrl}
              alt={previewPhoto.caption || 'Ảnh tình trạng da'}
              className="w-full max-h-[55vh] object-contain rounded-2xl bg-spa-cream border border-spa-border"
            />
            {previewPhoto.caption && (
              <p className="text-xs text-spa-muted text-center">{previewPhoto.caption}</p>
            )}
            <div className="grid grid-cols-3 gap-1.5">
              {(['before', 'progress', 'after'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => handleUpdatePhotoTag(previewPhoto, t)}
                  className={`py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                    previewPhoto.tag === t
                      ? 'bg-spa-rose text-white border-spa-rose-deep'
                      : 'bg-spa-cream text-spa-muted border-spa-border'
                  }`}
                >
                  {PHOTO_TAG_LABELS[t]}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => handleDeletePhoto(previewPhoto.id)}
              className="w-full py-2.5 rounded-xl border border-red-200 text-red-600 text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Xóa ảnh này</span>
            </button>
          </div>
        )}
      </Modal>
    </MobileShell>
  );
}
