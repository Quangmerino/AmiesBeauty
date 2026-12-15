import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Modal, ModalActions } from '../ui/Modal';
import { CurrencyHelper } from '../ui/CurrencyHelper';
import { FormErrorBanner } from '../ui/FormErrorBanner';
import { DatePickerField } from '../ui/DateTimePicker';
import { Button, Field, Input, MoneyInput, Segmented } from '../ui/form';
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
  /** Ghi chú mặc định khi mở (VD: "Tất toán công nợ") */
  defaultNote?: string;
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
  defaultNote,
  onConfirm,
}: PaymentModalProps) {
  const { showToast } = useToast();
  const uid = useId();
  const [amount, setAmount] = useState(0);
  const [formError, setFormError] = useState('');
  const [method, setMethod] = useState<'cash' | 'transfer'>('transfer');
  const [paidAt, setPaidAt] = useState(todayISO());
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const wasOpenRef = useRef(false);
  const initialAmountRef = useRef(0);

  const debt = pkg ? Math.max(0, pkg.totalPrice - pkg.paidAmount) : 0;

  // Chỉ reset khi modal vừa mở (không reset khi pkg đổi identity lúc đang mở)
  useEffect(() => {
    const isOpen = open && Boolean(pkg);
    if (isOpen && !wasOpenRef.current && pkg) {
      const d = Math.max(0, pkg.totalPrice - pkg.paidAmount);
      setAmount(d);
      initialAmountRef.current = d;
      setMethod('transfer');
      setPaidAt(todayISO());
      setNote(defaultNote || '');
      setFormError('');
    }
    wasOpenRef.current = isOpen;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pkg]);

  if (!pkg) return null;

  const safeAmount = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  const remainingAfter = Math.max(0, debt - safeAmount);
  const isDirty =
    open &&
    (amount !== initialAmountRef.current ||
      method !== 'transfer' ||
      paidAt !== todayISO() ||
      note !== (defaultNote || ''));

  const halfDebt = Math.round(debt / 2 / 1000) * 1000;
  const presets = [
    ...(halfDebt > 0 && halfDebt < debt ? [{ label: '50%', value: halfDebt }] : []),
    ...(debt > 0 ? [{ label: 'Đóng đủ', value: debt }] : []),
  ];

  const fail = (msg: string) => {
    setFormError(msg);
    showToast(msg, 'error');
  };

  const handleSubmit = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (saving) return;
    setFormError('');
    if (debt <= 0) return fail('Gói này đã được thanh toán đủ.');
    if (!Number.isInteger(amount) || amount <= 0) return fail('Vui lòng nhập số tiền thu lớn hơn 0.');
    if (amount > debt) {
      return fail(`Số tiền thu không được vượt quá số nợ hiện tại (${formatVND(debt)}).`);
    }
    if (!paidAt) return fail('Vui lòng chọn ngày thu tiền.');
    if (paidAt > todayISO()) return fail('Ngày thu không được ở tương lai.');
    setSaving(true);
    try {
      await onConfirm({
        pkg,
        amount,
        method,
        paidAt,
        note: note.trim() || undefined,
      });
      onClose();
    } catch (err) {
      fail(getFriendlyErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const fid = (name: string) => `${uid}-${name}`;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Thu tiền / Trả nợ"
      busy={saving}
      confirmCloseMessage={isDirty ? 'Bạn có thay đổi chưa lưu. Đóng và bỏ phiếu thu này?' : undefined}
      footer={
        <div className="space-y-2">
          <FormErrorBanner message={formError} />
          <ModalActions>
            <Button variant="outline" onClick={onClose} disabled={saving}>
              Hủy
            </Button>
            <Button
              variant="success"
              onClick={() => handleSubmit()}
              loading={saving}
              disabled={debt <= 0}
            >
              {saving
                ? 'Đang lưu...'
                : remainingAfter === 0 && safeAmount > 0
                  ? 'Xác nhận tất toán'
                  : 'Xác nhận thu'}
            </Button>
          </ModalActions>
        </div>
      }
    >
      <form id="payment-form" noValidate onSubmit={handleSubmit} className="space-y-4">
        <div className="p-3.5 rounded-xl bg-spa-cream border border-spa-border space-y-2 min-w-0">
          <div className="min-w-0">
            {customerName && (
              <p className="text-sm font-bold text-spa-plum truncate">{customerName}</p>
            )}
            <p className="text-xs text-spa-muted break-words">{pkg.serviceName}</p>
          </div>
          <ProgressBar
            value={pkg.paidAmount}
            max={pkg.totalPrice}
            colorClass="bg-emerald-500"
            bgClass="bg-red-200"
          />
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs">
            <span className="text-spa-muted">
              Đã trả {formatVND(pkg.paidAmount)} / {formatVND(pkg.totalPrice)}
            </span>
            <span className="font-bold text-red-600">Nợ {formatVND(debt)}</span>
          </div>
        </div>

        <Field
          label="Số tiền thu (VNĐ)"
          htmlFor={fid('amount')}
          required
          error={amount > debt ? `Tối đa ${formatVND(debt)}.` : null}
        >
          <MoneyInput
            id={fid('amount')}
            value={amount}
            onValueChange={setAmount}
            invalid={amount > debt}
            className="font-semibold"
          />
          <CurrencyHelper amount={amount} showAmount={false} presets={presets} onSelect={setAmount} />
        </Field>

        {/* Live remaining debt preview */}
        {safeAmount > 0 && safeAmount <= debt && (
          <div
            className={`px-3 py-2 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
              remainingAfter === 0
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}
          >
            <span className="inline-flex items-center gap-1.5 font-medium">
              {remainingAfter === 0 && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
              <span>Còn nợ sau khi thu:</span>
            </span>
            <strong className="font-bold">
              {remainingAfter === 0 ? '0đ (Tất toán)' : formatVND(remainingAfter)}
            </strong>
          </div>
        )}

        <Field label="Phương thức thanh toán">
          <Segmented
            ariaLabel="Phương thức thanh toán"
            value={method}
            onChange={setMethod}
            options={[
              { value: 'transfer', label: 'Chuyển khoản' },
              { value: 'cash', label: 'Tiền mặt' },
            ]}
          />
        </Field>

        <DatePickerField
          label="Ngày thu"
          required
          mode="past"
          max={todayISO()}
          value={paidAt}
          onChange={setPaidAt}
        />

        <Field label="Ghi chú" htmlFor={fid('note')}>
          <Input
            id={fid('note')}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="VD: Thu đợt 2..."
          />
        </Field>
      </form>
    </Modal>
  );
}
