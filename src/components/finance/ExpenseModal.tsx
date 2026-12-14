import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '../ui/Modal';
import { CurrencyHelper } from '../ui/CurrencyHelper';
import { FormErrorBanner } from '../ui/FormErrorBanner';
import { useToast } from '../ui/Toast';
import type { ExpenseCategory, ExpenseRecord } from '../../types/models';
import { EXPENSE_CATEGORY_LABELS, generateId, todayISO } from '../../utils/format';
import { getFriendlyErrorMessage } from '../../utils/errors';

interface ExpenseModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (expense: ExpenseRecord) => Promise<void>;
}

export function ExpenseModal({ open, onClose, onSave }: ExpenseModalProps) {
  const { showToast } = useToast();
  const [title, setTitle] = useState('');
  const [formError, setFormError] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('supplies');
  const [amount, setAmount] = useState(500000);
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle('');
    setCategory('supplies');
    setAmount(500000);
    setDate(todayISO());
    setNote('');
    setFormError('');
  }, [open]);

  const handleSubmit = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    setFormError('');
    if (!title.trim()) {
      const msg = 'Vui lòng nhập tên khoản chi phí.';
      setFormError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!amount || amount <= 0) {
      const msg = 'Vui lòng nhập số tiền chi lớn hơn 0.';
      setFormError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!date) {
      const msg = 'Vui lòng chọn ngày chi.';
      setFormError(msg);
      showToast(msg, 'error');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        id: generateId('exp'),
        title: title.trim(),
        category,
        amount,
        date,
        note: note.trim() || undefined,
        createdAt: new Date().toISOString(),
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
      title="Ghi nhận chi phí Spa"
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
              className="flex-1 py-2.5 rounded-xl bg-spa-rose text-white text-sm font-semibold shadow-soft disabled:opacity-60"
            >
              {saving ? 'Đang lưu...' : 'Lưu chi phí'}
            </button>
          </div>
        </div>
      }
    >
      <form id="expense-form" noValidate onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="block text-xs font-semibold text-spa-plum mb-1">
            Khoản chi <span className="text-red-500">*</span>
          </label>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="VD: Nhập serum B5, Tiền điện tháng 12..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border text-sm"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Nhóm chi phí
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              className="w-full px-3 py-2.5 rounded-xl border border-spa-border text-sm bg-white"
            >
              {Object.entries(EXPENSE_CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Ngày chi
            </label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-spa-border text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-spa-plum mb-1">
            Số tiền (VNĐ) <span className="text-red-500">*</span>
          </label>
          <input
            type="number"
            required
            min={1000}
            step={10000}
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
            className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border text-sm font-semibold"
          />
          <CurrencyHelper
            amount={amount}
            presets={[
              { label: '200k', value: 200000 },
              { label: '500k', value: 500000 },
              { label: '1tr', value: 1000000 },
              { label: '2tr', value: 2000000 },
            ]}
            onSelect={setAmount}
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-spa-plum mb-1">Ghi chú</label>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Nhà cung cấp, hóa đơn..."
            className="w-full px-3.5 py-2 rounded-xl border border-spa-border text-sm"
          />
        </div>
      </form>
    </Modal>
  );
}
