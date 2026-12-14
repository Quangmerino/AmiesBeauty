import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { CurrencyHelper } from '../ui/CurrencyHelper';
import { FormErrorBanner } from '../ui/FormErrorBanner';
import { ProgressBar } from '../ui/ProgressBar';
import { useToast } from '../ui/Toast';
import type { CustomerPackage } from '../../types/models';
import { formatVND, todayISO } from '../../utils/format';
import { getFriendlyErrorMessage } from '../../utils/errors';

interface PaymentModalProps {
  open: boolean;
  onClose: () => void;
  pkg: CustomerPackage | null;
  customerName?: string;
  onConfirm: (input: {
    pkg: CustomerPackage;
    amount: number;
    method: 'cash' | 'transfer';
    paidAt: string;
    note?: string;
  }) => Promise<void>;
}

export function PaymentModal({
  open,
  onClose,
  pkg,
  customerName,
  onConfirm,
}: PaymentModalProps) {
  const { showToast } = useToast();
  const [amount, setAmount] = useState(0);
  const [formError, setFormError] = useState('');
  const [method, setMethod] = useState<'cash' | 'transfer'>('transfer');
  const [paidAt, setPaidAt] = useState(todayISO());
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const debt = pkg ? Math.max(0, pkg.totalPrice - pkg.paidAmount) : 0;

  useEffect(() => {
    if (!open || !pkg) return;
    setAmount(Math.max(0, pkg.totalPrice - pkg.paidAmount));
    setMethod('transfer');
    setPaidAt(todayISO());
    setNote('');
    setFormError('');
  }, [open, pkg]);

  const quickPresets = useMemo(() => {
    if (debt <= 0) return [];
    const list: { label: string; value: number }[] = [];
    const candidates = [
      { label: '200k', value: 200_000 },
      { label: '500k', value: 500_000 },
      { label: '1tr', value: 1_000_000 },
    ];
    for (const c of candidates) {
      if (c.value < debt) list.push(c);
    }
    const half = Math.round(debt / 2 / 1000) * 1000;
    if (half >= 100_000 && half < debt && !list.some((x) => x.value === half)) {
      list.push({ label: '50%', value: half });
    }
    list.push({ label: 'Đóng đủ', value: debt });
    return list;
  }, [debt]);

  if (!pkg) return null;

  const remainingAfter = Math.max(0, debt - (Number.isFinite(amount) ? Math.max(0, amount) : 0));

  const handleSubmit = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    setFormError('');
    if (!amount || amount <= 0) {
      const msg = 'Vui lòng nhập số tiền thu lớn hơn 0.';
      setFormError(msg);
      showToast(msg, 'error');
      return;
    }
    if (amount > debt) {
      const msg = `Số tiền thu không được vượt quá số nợ hiện tại (${formatVND(debt)}).`;
      setFormError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!paidAt) {
      const msg = 'Vui lòng chọn ngày thu tiền.';
      setFormError(msg);
      showToast(msg, 'error');
      return;
    }
    setSaving(true);
    try {
      await onConfirm({
        pkg,
        amount: Math.min(debt, amount),
        method,
        paidAt,
        note,
      });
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
      title="Thu tiền / Trả nợ"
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
              className="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold shadow-soft disabled:opacity-60"
            >
              {saving
                ? 'Đang lưu...'
                : remainingAfter === 0
                  ? 'Xác nhận tất toán'
                  : 'Xác nhận thu tiền'}
            </button>
          </div>
        </div>
      }
    >
      <form id="payment-form" noValidate onSubmit={handleSubmit} className="space-y-3.5">
        <div className="p-3.5 rounded-xl bg-spa-cream border border-spa-border space-y-2">
          <div>
            {customerName && (
              <p className="text-xs font-bold text-spa-plum">{customerName}</p>
            )}
            <p className="text-xs text-spa-muted">{pkg.serviceName}</p>
          </div>
          <ProgressBar
            value={pkg.paidAmount}
            max={pkg.totalPrice}
            colorClass="bg-emerald-500"
            bgClass="bg-red-200"
          />
          <div className="flex items-center justify-between text-xs">
            <span className="text-spa-muted">
              Đã trả {formatVND(pkg.paidAmount)} / {formatVND(pkg.totalPrice)}
            </span>
            <span className="font-bold text-red-600">Nợ {formatVND(debt)}</span>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-semibold text-spa-plum">
              Số tiền thu (VNĐ)
            </label>
            <button
              type="button"
              onClick={() => setAmount(debt)}
              className="text-xs font-semibold text-spa-rose-deep hover:underline"
            >
              Đóng đủ ({formatVND(debt)})
            </button>
          </div>
          <input
            type="number"
            required
            min={1000}
            max={debt}
            step={10000}
            value={amount || ''}
            onChange={(e) => setAmount(Number(e.target.value))}
            className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-spa-border text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-400/50"
          />
          <CurrencyHelper
            amount={amount}
            presets={quickPresets}
            onSelect={setAmount}
          />
        </div>

        {/* Live remaining debt preview */}
        {amount > 0 && amount <= debt && (
          <div
            className={`px-3 py-2 rounded-xl border text-xs flex items-center justify-between ${
              remainingAfter === 0
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}
          >
            <span className="inline-flex items-center gap-1.5 font-medium">
              {remainingAfter === 0 && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
              <span>Còn nợ sau khi thu:</span>
            </span>
            <strong className="font-bold">
              {remainingAfter === 0 ? '0đ (Tất toán)' : formatVND(remainingAfter)}
            </strong>
          </div>
        )}

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-spa-plum">
            Phương thức thanh toán
          </label>
          <div className="grid grid-cols-2 gap-2">
            {(['transfer', 'cash'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMethod(m)}
                className={`py-2.5 rounded-xl text-xs font-semibold border transition-colors ${
                  method === m
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-700'
                    : 'bg-white border-spa-border text-spa-muted'
                }`}
              >
                {m === 'transfer' ? 'Chuyển khoản' : 'Tiền mặt'}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Ngày thu
            </label>
            <input
              type="date"
              required
              value={paidAt}
              onChange={(e) => setPaidAt(e.target.value)}
              className="w-full min-w-0 px-3 py-2.5 rounded-xl border border-spa-border text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Ghi chú
            </label>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="VD: Thu đợt 2..."
              className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-spa-border text-sm"
            />
          </div>
        </div>
      </form>
    </Modal>
  );
}
