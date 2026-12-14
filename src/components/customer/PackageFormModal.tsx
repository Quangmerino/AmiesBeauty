import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '../ui/Modal';
import { CurrencyHelper } from '../ui/CurrencyHelper';
import { FormErrorBanner } from '../ui/FormErrorBanner';
import { useToast } from '../ui/Toast';
import type {
  CustomerPackage,
  ServiceCategory,
  ServiceTemplate,
  Technician,
} from '../../types/models';
import {
  CATEGORY_LABELS,
  addDaysISO,
  generateId,
  todayISO,
} from '../../utils/format';
import { getFriendlyErrorMessage } from '../../utils/errors';

interface PackageFormModalProps {
  open: boolean;
  onClose: () => void;
  customerId: string;
  services: ServiceTemplate[];
  technicians?: Technician[];
  initial?: CustomerPackage | null;
  onSave: (
    pkg: CustomerPackage,
    initialPayment?: { amount: number; method: 'cash' | 'transfer'; paidAt: string; note?: string },
    initialSession?: { technicianName?: string; skinStatusNote?: string }
  ) => Promise<void>;
}

export function PackageFormModal({
  open,
  onClose,
  customerId,
  services,
  technicians = [],
  initial,
  onSave,
}: PackageFormModalProps) {
  const { showToast } = useToast();
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [formError, setFormError] = useState('');
  const [serviceName, setServiceName] = useState('');
  const [category, setCategory] = useState<ServiceCategory>('hair_removal');
  const [cycleDays, setCycleDays] = useState(25);
  const [totalSessions, setTotalSessions] = useState(10);
  const [totalPrice, setTotalPrice] = useState(1500000);
  const [paidAmount, setPaidAmount] = useState(1500000);
  const [method, setMethod] = useState<'cash' | 'transfer'>('transfer');
  const [purchasedAt, setPurchasedAt] = useState(todayISO());
  const [expiresAt, setExpiresAt] = useState('');
  const [nextDueDate, setNextDueDate] = useState(todayISO());
  const [doFirstSessionNow, setDoFirstSessionNow] = useState(true);
  const [firstTechName, setFirstTechName] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const isEditing = Boolean(initial);
  const activeTechs = technicians.filter((t) => t.active);

  useEffect(() => {
    if (!open) return;
    setFormError('');
    if (initial) {
      setSelectedTemplateId('');
      setServiceName(initial.serviceName);
      setCategory(initial.category);
      setCycleDays(initial.cycleDays);
      setTotalSessions(initial.totalSessions);
      setTotalPrice(initial.totalPrice);
      setPaidAmount(initial.paidAmount);
      setPurchasedAt(initial.purchasedAt);
      setExpiresAt(initial.expiresAt || '');
      setNextDueDate(initial.nextDueDate || '');
      setDoFirstSessionNow(false);
      setFirstTechName('');
      setNotes(initial.notes || '');
      return;
    }

    const first = services[0];
    if (first) {
      setSelectedTemplateId(first.id);
      setServiceName(first.name);
      setCategory(first.category);
      setCycleDays(first.defaultCycleDays);
      setTotalSessions(first.defaultSessions);
      setTotalPrice(first.defaultPrice);
      setPaidAmount(first.defaultPrice);
    } else {
      setSelectedTemplateId('');
      setServiceName('');
    }
    const today = todayISO();
    setPurchasedAt(today);
    setExpiresAt('');
    setNextDueDate(today);
    setDoFirstSessionNow(true);
    setFirstTechName(activeTechs[0]?.name || '');
    setNotes('');
  }, [open, initial, services]);

  const handleTemplateChange = (id: string) => {
    setSelectedTemplateId(id);
    const tpl = services.find((s) => s.id === id);
    if (tpl) {
      setServiceName(tpl.name);
      setCategory(tpl.category);
      setCycleDays(tpl.defaultCycleDays);
      setTotalSessions(tpl.defaultSessions);
      setTotalPrice(tpl.defaultPrice);
      setPaidAmount(tpl.defaultPrice);
    }
  };

  const handleSubmit = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    setFormError('');
    if (!serviceName.trim()) {
      const msg = 'Vui lòng nhập tên gói dịch vụ.';
      setFormError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!purchasedAt) {
      const msg = 'Vui lòng chọn ngày mua gói.';
      setFormError(msg);
      showToast(msg, 'error');
      return;
    }
    if (totalSessions < 1 || cycleDays < 1) {
      const msg = 'Tổng số buổi và chu kỳ nhắc phải từ 1 trở lên.';
      setFormError(msg);
      showToast(msg, 'error');
      return;
    }
    if (totalPrice < 0 || Number.isNaN(totalPrice)) {
      const msg = 'Tổng giá gói không hợp lệ.';
      setFormError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!isEditing && (paidAmount < 0 || paidAmount > totalPrice)) {
      const msg = 'Số tiền thanh toán trước phải nằm trong khoảng từ 0 đến tổng giá gói.';
      setFormError(msg);
      showToast(msg, 'error');
      return;
    }
    setSaving(true);
    try {
      const safeSessions = Math.max(1, totalSessions);
      const safeCycle = Math.max(1, cycleDays);
      const safePrice = Math.max(0, totalPrice);

      if (initial) {
        const clampedUsed = Math.min(safeSessions, initial.usedSessions);
        const isDone = clampedUsed >= safeSessions;
        const updatedPkg: CustomerPackage = {
          ...initial,
          serviceName: serviceName.trim(),
          category,
          cycleDays: safeCycle,
          totalSessions: safeSessions,
          usedSessions: clampedUsed,
          totalPrice: safePrice,
          paidAmount: Math.min(safePrice, initial.paidAmount),
          purchasedAt,
          expiresAt: expiresAt || undefined,
          nextDueDate: isDone ? undefined : nextDueDate || initial.nextDueDate,
          status:
            initial.status === 'paused'
              ? 'paused'
              : isDone
                ? 'completed'
                : 'active',
          notes: notes.trim() || undefined,
        };
        await onSave(updatedPkg);
        onClose();
        return;
      }

      const safePaid = Math.min(safePrice, Math.max(0, paidAmount));
      const usedNow = doFirstSessionNow ? 1 : 0;
      const isDoneImmediately = usedNow >= safeSessions;
      const computedNextDue = isDoneImmediately
        ? undefined
        : doFirstSessionNow
          ? addDaysISO(purchasedAt, safeCycle)
          : purchasedAt;

      const pkg: CustomerPackage = {
        id: generateId('pkg'),
        customerId,
        serviceName: serviceName.trim(),
        category,
        cycleDays: safeCycle,
        totalSessions: safeSessions,
        usedSessions: usedNow,
        totalPrice: safePrice,
        paidAmount: safePaid,
        purchasedAt,
        expiresAt: expiresAt || undefined,
        nextDueDate: computedNextDue,
        status: isDoneImmediately ? 'completed' : 'active',
        notes: notes.trim() || undefined,
      };
      await onSave(
        pkg,
        safePaid > 0
          ? { amount: safePaid, method, paidAt: purchasedAt, note: 'Thanh toán khi mở gói' }
          : undefined,
        doFirstSessionNow
          ? {
              technicianName: firstTechName.trim() || undefined,
              skinStatusNote: 'Thực hiện buổi #1 ngay khi mở gói.',
            }
          : undefined
      );
      onClose();
    } catch (err) {
      const msg = getFriendlyErrorMessage(err);
      setFormError(msg);
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? 'Chỉnh sửa gói dịch vụ' : 'Thêm gói dịch vụ mới'}
      footer={
        <div className="space-y-2">
          <FormErrorBanner message={formError} />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl border border-spa-border text-sm font-medium text-spa-muted"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={() => handleSubmit()}
              disabled={saving}
              className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-spa-rose to-spa-rose-deep text-white text-sm font-semibold shadow-soft disabled:opacity-60"
            >
              {saving ? 'Đang lưu...' : isEditing ? 'Lưu thay đổi' : 'Tạo gói dịch vụ'}
            </button>
          </div>
        </div>
      }
    >
      <form id="package-form" noValidate onSubmit={handleSubmit} className="space-y-3.5">
        {!isEditing && services.length > 0 && (
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Chọn nhanh từ danh mục dịch vụ
            </label>
            <select
              value={selectedTemplateId}
              onChange={(e) => handleTemplateChange(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border text-sm bg-white focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
            >
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.defaultSessions} buổi)
                </option>
              ))}
              <option value="">-- Tự nhập tên dịch vụ --</option>
            </select>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-spa-plum mb-1">
            Tên gói dịch vụ <span className="text-red-500">*</span>
          </label>
          <input
            required
            value={serviceName}
            onChange={(e) => setServiceName(e.target.value)}
            placeholder="VD: Triệt lông nách Diode Laser"
            className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Nhóm dịch vụ
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ServiceCategory)}
              className="w-full px-3 py-2.5 rounded-xl border border-spa-border text-sm bg-white"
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
              Ngày mua gói
            </label>
            <input
              type="date"
              value={purchasedAt}
              onChange={(e) => setPurchasedAt(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-spa-border text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Tổng số buổi
            </label>
            <input
              type="number"
              min={1}
              value={totalSessions}
              onChange={(e) => setTotalSessions(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Chu kỳ nhắc (ngày)
            </label>
            <input
              type="number"
              min={1}
              value={cycleDays}
              onChange={(e) => setCycleDays(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border text-sm"
            />
          </div>
        </div>

        {isEditing ? (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-spa-plum mb-1">
                Tổng giá gói (VNĐ)
              </label>
              <input
                type="number"
                min={0}
                step={50000}
                value={totalPrice}
                onChange={(e) => setTotalPrice(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-spa-plum mb-1">
                Ngày hẹn tiếp theo
              </label>
              <input
                type="date"
                value={nextDueDate}
                onChange={(e) => setNextDueDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-spa-border text-sm"
              />
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-spa-plum mb-1">
                  Tổng giá gói (VNĐ)
                </label>
                <input
                  type="number"
                  min={0}
                  step={50000}
                  value={totalPrice}
                  onChange={(e) => setTotalPrice(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border text-sm"
                />
                <CurrencyHelper amount={totalPrice} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-spa-plum mb-1">
                  Đã thanh toán trước
                </label>
                <input
                  type="number"
                  min={0}
                  max={totalPrice}
                  step={50000}
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border text-sm"
                />
                <CurrencyHelper
                  amount={paidAmount}
                  presets={[
                    { label: '50%', value: Math.round(totalPrice / 2) },
                    { label: 'Đủ', value: totalPrice },
                  ]}
                  onSelect={setPaidAmount}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-spa-plum mb-1">
                Hình thức thanh toán
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['transfer', 'cash'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMethod(m)}
                    className={`py-2 rounded-xl text-xs font-semibold border transition-colors ${
                      method === m
                        ? 'bg-spa-rose-soft border-spa-rose text-spa-rose-deep'
                        : 'bg-white border-spa-border text-spa-muted'
                    }`}
                  >
                    {m === 'transfer' ? 'Chuyển khoản' : 'Tiền mặt'}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-spa-cream border border-spa-border space-y-2">
              <label className="flex items-center gap-2 text-xs font-semibold text-spa-plum cursor-pointer">
                <input
                  type="checkbox"
                  checked={doFirstSessionNow}
                  onChange={(e) => setDoFirstSessionNow(e.target.checked)}
                  className="w-4 h-4 accent-spa-rose"
                />
                <span>Thực hiện luôn buổi #1 hôm nay (tự trừ 1 buổi & hẹn chu kỳ)</span>
              </label>

              {doFirstSessionNow && (
                <div>
                  <label className="block text-[11px] font-semibold text-spa-muted mb-1">
                    KTV thực hiện buổi #1 (tùy chọn)
                  </label>
                  {activeTechs.length > 0 ? (
                    <select
                      value={firstTechName}
                      onChange={(e) => setFirstTechName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-spa-border bg-white text-xs"
                    >
                      <option value="">-- Chọn KTV --</option>
                      {activeTechs.map((t) => (
                        <option key={t.id} value={t.name}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      value={firstTechName}
                      onChange={(e) => setFirstTechName(e.target.value)}
                      placeholder="VD: KTV Lan"
                      className="w-full px-3 py-2 rounded-xl border border-spa-border bg-white text-xs"
                    />
                  )}
                </div>
              )}
            </div>
          </>
        )}

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-semibold text-spa-plum">
              Hạn sử dụng gói (tùy chọn)
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setExpiresAt(addDaysISO(purchasedAt, 180))}
                className="text-[11px] font-semibold text-spa-rose-deep hover:underline"
              >
                +6 tháng
              </button>
              <span className="text-spa-muted">·</span>
              <button
                type="button"
                onClick={() => setExpiresAt(addDaysISO(purchasedAt, 365))}
                className="text-[11px] font-semibold text-spa-rose-deep hover:underline"
              >
                +12 tháng
              </button>
            </div>
          </div>
          <input
            type="date"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-spa-plum mb-1">
            Ghi chú gói
          </label>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ghi chú ưu đãi, cam kết..."
            className="w-full px-3.5 py-2 rounded-xl border border-spa-border text-sm"
          />
        </div>
      </form>
    </Modal>
  );
}
