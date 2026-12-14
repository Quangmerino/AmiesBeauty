import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '../ui/Modal';
import { CurrencyHelper } from '../ui/CurrencyHelper';
import { FormErrorBanner } from '../ui/FormErrorBanner';
import { useToast } from '../ui/Toast';
import type { CustomerPackage } from '../../types/models';
import { formatVND, todayISO } from '../../utils/format';
import { getFriendlyErrorMessage } from '../../utils/errors';

interface PaymentModalProps {
  open: boolean;
  onClose: () => void;
  pkg: CustomerPackage | null;
  onConfirm: (input: {
    pkg: CustomerPackage;
    amount: number;
    method: 'cash' | 'transfer';
    paidAt: string;
    note?: string;
  }) => Promise<void>;
}

export function PaymentModal({ open, onClose, pkg, onConfirm }: PaymentModalProps) {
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

  if (!pkg) return null;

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
      title="Thu thêm tiền / Trả nợ"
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
              {saving ? 'Đang lưu...' : 'Xác nhận thu tiền'}
            </button>
          </div>
        </div>
      }
    >
      <form id="payment-form" noValidate onSubmit={handleSubmit} className="space-y-3.5">
        <div className="p-3.5 rounded-xl bg-spa-cream border border-spa-border space-y-1">
          <p className="text-xs text-spa-muted">{pkg.serviceName}</p>
          <div className="flex justify-between text-xs">
            <span>Còn nợ hiện tại:</span>
            <span className="font-bold text-red-600">{formatVND(debt)}</span>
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
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
            className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border text-sm font-semibold"
          />
          <CurrencyHelper
            amount={amount}
            presets={[
              ...(debt >= 200000 ? [{ label: '50%', value: Math.round(debt / 2) }] : []),
              { label: 'Đóng đủ', value: debt },
            ]}
            onSelect={setAmount}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Ngày thu
            </label>
            <input
              type="date"
              required
              value={paidAt}
              onChange={(e) => setPaidAt(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-spa-border text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Phương thức
            </label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as 'cash' | 'transfer')}
              className="w-full px-3 py-2.5 rounded-xl border border-spa-border text-sm bg-white"
            >
              <option value="transfer">Chuyển khoản</option>
              <option value="cash">Tiền mặt</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-spa-plum mb-1">
            Ghi chú
          </label>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="VD: Thu đợt 2..."
            className="w-full px-3.5 py-2 rounded-xl border border-spa-border text-sm"
          />
        </div>
      </form>
    </Modal>
  );
}
