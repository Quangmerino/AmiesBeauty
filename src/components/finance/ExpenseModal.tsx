import { useEffect, useId, useState, type FormEvent } from 'react';
import { Modal, ModalActions } from '../ui/Modal';
import { FormErrorBanner } from '../ui/FormErrorBanner';
import { DatePickerField } from '../ui/DateTimePicker';
import { Button, Field, Input, MoneyInput, Select, ToggleChip } from '../ui/form';
import { useToast } from '../ui/Toast';
import { useApp } from '../../store/AppContext';
import type { ExpenseCategory, ExpenseRecord } from '../../types/models';
import { EXPENSE_CATEGORY_LABELS, formatVND, generateId } from '../../utils/format';
import { getFriendlyErrorMessage } from '../../utils/errors';

interface ExpenseModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (expense: ExpenseRecord) => Promise<void>;
}

const AMOUNT_PRESETS = [
  { label: '200k', value: 200_000 },
  { label: '500k', value: 500_000 },
  { label: '1tr', value: 1_000_000 },
  { label: '2tr', value: 2_000_000 },
];

const MIN_AMOUNT = 1_000;

export function ExpenseModal({ open, onClose, onSave }: ExpenseModalProps) {
  const { showToast } = useToast();
  const { today } = useApp();
  const ids = { title: useId(), category: useId(), amount: useId(), note: useId() };

  const [title, setTitle] = useState('');
  const [formError, setFormError] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('supplies');
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle('');
    setCategory('supplies');
    setAmount(0);
    setDate(today);
    setNote('');
    setFormError('');
    // Chỉ reset khi mở modal
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const fail = (msg: string) => {
    setFormError(msg);
    showToast(msg, 'error');
  };

  const handleSubmit = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (saving) return;
    setFormError('');
    if (!title.trim()) {
      fail('Vui lòng nhập tên khoản chi phí.');
      return;
    }
    if (!Number.isInteger(amount) || amount < MIN_AMOUNT) {
      fail(`Số tiền chi phải là số nguyên từ ${formatVND(MIN_AMOUNT)} trở lên.`);
      return;
    }
    if (!date) {
      fail('Vui lòng chọn ngày chi.');
      return;
    }
    if (date > today) {
      fail('Ngày chi không được ở tương lai.');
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
      fail(getFriendlyErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const dirty = Boolean(title.trim() || note.trim() || amount > 0);

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={saving}
      confirmCloseMessage={dirty && !saving ? 'Bỏ khoản chi đang nhập?' : undefined}
      title="Ghi nhận chi phí Spa"
      footer={
        <div className="space-y-2">
          <FormErrorBanner message={formError} />
          <ModalActions>
            <Button variant="outline" onClick={onClose} disabled={saving}>
              Hủy
            </Button>
            <Button onClick={() => handleSubmit()} loading={saving}>
              {saving ? 'Đang lưu...' : 'Lưu chi phí'}
            </Button>
          </ModalActions>
        </div>
      }
    >
      <form id="expense-form" noValidate onSubmit={handleSubmit} className="space-y-4">
        <Field label="Khoản chi" htmlFor={ids.title} required>
          <Input
            id={ids.title}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="VD: Nhập serum B5, Tiền điện tháng 12..."
          />
        </Field>

        <Field label="Nhóm chi phí" htmlFor={ids.category}>
          <Select
            id={ids.category}
            value={category}
            onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
          >
            {Object.entries(EXPENSE_CATEGORY_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </Select>
        </Field>

        <Field
          label="Số tiền (VNĐ)"
          htmlFor={ids.amount}
          required
          hint={amount > 0 ? `= ${formatVND(amount)}` : 'Tối thiểu 1.000đ'}
        >
          <MoneyInput
            id={ids.amount}
            value={amount}
            onValueChange={setAmount}
            className="font-semibold"
          />
          <div className="flex flex-wrap gap-2 pt-1">
            {AMOUNT_PRESETS.map((p) => (
              <ToggleChip
                key={p.value}
                active={amount === p.value}
                onClick={() => setAmount(p.value)}
              >
                {p.label}
              </ToggleChip>
            ))}
          </div>
        </Field>

        <DatePickerField
          label="Ngày chi"
          required
          mode="past"
          max={today}
          value={date}
          onChange={setDate}
        />

        <Field label="Ghi chú" htmlFor={ids.note}>
          <Input
            id={ids.note}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Nhà cung cấp, hóa đơn..."
          />
        </Field>
      </form>
    </Modal>
  );
}
