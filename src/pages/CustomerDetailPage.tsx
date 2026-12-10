import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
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
import { useToast } from '../components/ui/Toast';
import { useApp } from '../store/AppContext';
import type { CustomerPackage, CustomerPhoto } from '../types/models';
import {
  CATEGORY_LABELS,
  diffDaysFromToday,
  formatDateVN,
  formatVND,
  generateId,
  todayISO,
} from '../utils/format';
import { compressImageFile } from '../utils/image';
import { openZaloWithReminder } from '../services/zaloService';

type DetailTab = 'profile' | 'packages' | 'payments';

export function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const {
    settings,
    services,
    customers,
    packages,
    sessionLogs,
    payments,
    saveCustomer,
    deleteCustomer,
    listCustomerPhotos,
    saveCustomerPhoto,
    deleteCustomerPhoto,
    savePackage,
    checkinSession,
    recordPayment,
  } = useApp();

  const [tab, setTab] = useState<DetailTab>('profile');
  const [showEditCustomer, setShowEditCustomer] = useState(false);
  const [showAddPackage, setShowAddPackage] = useState(false);
  const [checkinPkg, setCheckinPkg] = useState<CustomerPackage | null>(null);
  const [paymentPkg, setPaymentPkg] = useState<CustomerPackage | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<CustomerPhoto | null>(null);
  const [photos, setPhotos] = useState<CustomerPhoto[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const customer = useMemo(() => customers.find((c) => c.id === id), [customers, id]);

  useEffect(() => {
    if (!id) return;
    let active = true;
    listCustomerPhotos(id).then((res) => {
      if (active) setPhotos(res);
    });
    return () => {
      active = false;
    };
  }, [id, listCustomerPhotos]);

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
    if (!window.confirm(`Xóa hồ sơ khách hàng ${customer.fullName}?`)) return;
    await deleteCustomer(customer.id);
    showToast('Đã xóa hồ sơ khách hàng', 'info');
    navigate('/customers');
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
      <Card className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <a
            href={`tel:${customer.phone}`}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-semibold border border-emerald-200"
          >
            <Phone className="w-3.5 h-3.5" />
            <span>Gọi ngay</span>
          </a>
          <button
            type="button"
            onClick={handleZalo}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-50 text-sky-700 text-xs font-semibold border border-sky-200"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>Nhắn Zalo</span>
          </button>
        </div>
        <button
          type="button"
          onClick={() => setShowEditCustomer(true)}
          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-spa-rose-soft text-spa-rose-deep text-xs font-semibold"
        >
          <Edit3 className="w-3.5 h-3.5" />
          <span>Sửa hồ sơ</span>
        </button>
      </Card>

      {/* Sub-tabs */}
      <div className="grid grid-cols-3 gap-1.5 p-1 bg-white border border-spa-border rounded-2xl">
        {[
          { key: 'profile', label: 'Hồ sơ & Bệnh lý' },
          { key: 'packages', label: `Gói (${custPackages.length})` },
          { key: 'payments', label: 'Công nợ' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key as DetailTab)}
            className={`py-2 px-2 rounded-xl text-xs font-semibold transition-colors ${
              tab === t.key
                ? 'bg-spa-rose text-white shadow-sm'
                : 'text-spa-muted hover:text-spa-plum'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: PROFILE & PATHOLOGY */}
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
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-spa-muted">
                Thông tin & Tình trạng da
              </h3>
              {customer.birthday && (
                <span className="text-xs text-spa-muted">
                  Sinh nhật: {formatDateVN(customer.birthday)}
                </span>
              )}
            </div>
            {customer.skinConditions.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {customer.skinConditions.map((tag) => (
                  <Badge key={tag} variant="rose">
                    {tag}
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="text-xs text-spa-muted">Chưa gắn tag bệnh lý.</p>
            )}
            <div>
              <p className="text-xs font-semibold text-spa-plum mb-1">
                Mô tả bệnh lý chi tiết
              </p>
              <p className="text-xs text-spa-muted leading-relaxed">
                {customer.pathologyNotes || 'Chưa có ghi chú bệnh lý.'}
              </p>
            </div>
          </Card>

          <Card className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-spa-muted">
              Phác đồ & Thông số điều trị
            </h3>
            <div>
              <p className="text-xs font-semibold text-spa-plum mb-1">
                Phương pháp & Phác đồ điều trị
              </p>
              <p className="text-xs text-spa-muted leading-relaxed">
                {customer.treatmentProtocol || 'Chưa cập nhật phác đồ.'}
              </p>
            </div>
            {customer.homecareNotes && (
              <div>
                <p className="text-xs font-semibold text-spa-plum mb-1">
                  Sản phẩm tại nhà
                </p>
                <p className="text-xs text-spa-muted leading-relaxed">
                  {customer.homecareNotes}
                </p>
              </div>
            )}
            {customer.deviceSettings && (
              <div className="p-2.5 rounded-xl bg-spa-cream border border-spa-border">
                <p className="text-[11px] font-semibold text-spa-rose-deep">
                  Thông số máy / Liều lượng (Filler, Botox)
                </p>
                <p className="text-xs text-spa-plum mt-0.5">{customer.deviceSettings}</p>
              </div>
            )}
          </Card>

          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-spa-muted">
                Hình ảnh tình trạng da ({photos.length})
              </h3>
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                disabled={uploadingPhoto}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-spa-rose-soft text-spa-rose-deep text-xs font-semibold"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{uploadingPhoto ? 'Đang tải...' : '+ Thêm ảnh'}</span>
              </button>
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
            onClick={() => setShowAddPackage(true)}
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

              return (
                <Card key={pkg.id} className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-medium text-spa-rose-deep">
                        {CATEGORY_LABELS[pkg.category]} • Chu kỳ {pkg.cycleDays} ngày
                      </span>
                      <h4 className="text-sm font-bold text-spa-plum">
                        {pkg.serviceName}
                      </h4>
                    </div>
                    {pkg.status === 'completed' ? (
                      <Badge variant="success">Hoàn thành</Badge>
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
                        {pkg.nextDueDate ? formatDateVN(pkg.nextDueDate) : 'Đã xong'}
                      </strong>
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
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-spa-plum">
                        Buổi #{log.sessionNumber} • {formatDateVN(log.date)}
                      </span>
                      {log.technicianName && (
                        <span className="text-spa-muted">{log.technicianName}</span>
                      )}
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
          </Card>

          {custPackages.map((pkg) => {
            const debt = Math.max(0, pkg.totalPrice - pkg.paidAmount);
            return (
              <Card key={pkg.id} className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-spa-plum">{pkg.serviceName}</h4>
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

                <div className="flex items-center justify-between text-xs">
                  <span className="text-spa-muted">
                    Đã trả: <strong className="text-emerald-700">{formatVND(pkg.paidAmount)}</strong> /{' '}
                    {formatVND(pkg.totalPrice)}
                  </span>
                  {debt > 0 && (
                    <button
                      type="button"
                      onClick={() => setPaymentPkg(pkg)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>Thu tiền</span>
                    </button>
                  )}
                </div>
              </Card>
            );
          })}

          {custPayments.length > 0 && (
            <Card className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-spa-muted">
                Lịch sử thu tiền ({custPayments.length})
              </h3>
              <div className="space-y-2">
                {custPayments.map((pay) => (
                  <div
                    key={pay.id}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-spa-cream/70 border border-spa-border text-xs"
                  >
                    <div>
                      <p className="font-semibold text-spa-plum">
                        +{formatVND(pay.amount)}{' '}
                        <span className="font-normal text-spa-muted">
                          ({pay.method === 'transfer' ? 'Chuyển khoản' : 'Tiền mặt'})
                        </span>
                      </p>
                      {pay.note && <p className="text-spa-muted">{pay.note}</p>}
                    </div>
                    <span className="text-spa-muted">{formatDateVN(pay.paidAt)}</span>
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
        onSave={async (updated) => {
          await saveCustomer(updated);
          showToast('Đã cập nhật hồ sơ khách hàng');
        }}
      />

      <PackageFormModal
        open={showAddPackage}
        onClose={() => setShowAddPackage(false)}
        customerId={customer.id}
        services={services}
        onSave={async (pkg, initialPayment) => {
          await savePackage(pkg, initialPayment);
          showToast('Đã thêm gói dịch vụ mới');
        }}
      />

      <CheckinModal
        open={Boolean(checkinPkg)}
        onClose={() => setCheckinPkg(null)}
        pkg={checkinPkg}
        onConfirm={async (input) => {
          await checkinSession(input);
          showToast('Đã check-in trừ 1 buổi thành công');
        }}
      />

      <PaymentModal
        open={Boolean(paymentPkg)}
        onClose={() => setPaymentPkg(null)}
        pkg={paymentPkg}
        onConfirm={async (input) => {
          await recordPayment(input);
          showToast('Đã ghi nhận thanh toán');
        }}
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
              className="w-full max-h-[60vh] object-contain rounded-2xl bg-spa-cream border border-spa-border"
            />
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
