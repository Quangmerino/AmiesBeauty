import { useId, useState } from 'react';
import { DatePickerField } from '../ui/DateTimePicker';
import {
  Field,
  FieldRow,
  Input,
  MoneyInput,
  Segmented,
  Textarea,
} from '../ui/form';
import type { ServiceTemplate, SpaProduct } from '../../types/models';
import {
  findSuggestedDebtItem,
  type DebtCategory,
  type DebtDraft,
} from '../../utils/debt';
import { formatVND } from '../../utils/format';

interface DebtFieldsSectionProps {
  value: DebtDraft;
  onChange: (next: DebtDraft) => void;
  services: ServiceTemplate[];
  products: SpaProduct[];
  today: string;
  onClearError?: () => void;
}

export function DebtFieldsSection({
  value,
  onChange,
  services,
  products,
  today,
  onClearError,
}: DebtFieldsSectionProps) {
  const uid = useId();
  const [amountTouched, setAmountTouched] = useState(false);

  const fid = (name: string) => `${uid}-${name}`;

  const patch = (partial: Partial<DebtDraft>) => {
    onClearError?.();
    onChange({ ...value, ...partial });
  };

  const handleDebtTypeChange = (nextType: DebtCategory) => {
    onClearError?.();
    onChange({
      ...value,
      debtType: nextType,
      title: '',
      totalPrice: amountTouched ? value.totalPrice : 0,
    });
  };

  const handleTitleChange = (title: string) => {
    onClearError?.();
    if (!amountTouched) {
      const matched = findSuggestedDebtItem(title, value.debtType, services, products);
      if (matched && matched.price > 0) {
        onChange({ ...value, title, totalPrice: matched.price });
        return;
      }
    }
    onChange({ ...value, title });
  };

  const remainingDebt = Math.max(0, value.totalPrice - value.paidAmount);

  return (
    <div className="space-y-4">
      <Field label="Loại khoản nợ">
        <Segmented<DebtCategory>
          ariaLabel="Loại khoản nợ"
          value={value.debtType}
          onChange={handleDebtTypeChange}
          options={[
            { value: 'single_service', label: 'Dịch vụ lẻ' },
            { value: 'product', label: 'Mỹ phẩm' },
            { value: 'other', label: 'Nợ khác' },
          ]}
        />
      </Field>

      <Field
        label="Nội dung khoản nợ"
        htmlFor={fid('title')}
        required
        hint={
          value.debtType !== 'other'
            ? 'Có thể chọn từ gợi ý hoặc gõ nội dung tự do'
            : undefined
        }
      >
        <Input
          id={fid('title')}
          list={value.debtType !== 'other' ? fid('suggestions') : undefined}
          value={value.title}
          onChange={(e) => handleTitleChange(e.target.value)}
          placeholder={
            value.debtType === 'product'
              ? 'VD: Serum B5 phục hồi'
              : value.debtType === 'single_service'
                ? 'VD: Gội đầu dưỡng sinh / Làm Nail'
                : 'VD: Nợ cũ / Tiền cọc còn thiếu'
          }
        />
        {value.debtType === 'single_service' && (
          <datalist id={fid('suggestions')}>
            {services.map((s) => (
              <option key={s.id} value={s.name} />
            ))}
          </datalist>
        )}
        {value.debtType === 'product' && (
          <datalist id={fid('suggestions')}>
            {products.map((p) => (
              <option key={p.id} value={p.name} />
            ))}
          </datalist>
        )}
      </Field>

      <FieldRow>
        <Field label="Tổng tiền (VNĐ)" htmlFor={fid('total')} required>
          <MoneyInput
            id={fid('total')}
            value={value.totalPrice}
            onValueChange={(v) => {
              setAmountTouched(true);
              patch({ totalPrice: v });
            }}
            placeholder="VD: 500.000"
          />
        </Field>
        <Field label="Đã trả trước" htmlFor={fid('paid')}>
          <MoneyInput
            id={fid('paid')}
            value={value.paidAmount}
            onValueChange={(v) => patch({ paidAmount: v })}
            placeholder="0"
          />
        </Field>
      </FieldRow>

      <div className="p-3 rounded-2xl bg-red-50/70 border border-red-200/80 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-red-800">Số tiền ghi nợ còn lại</span>
        <span className="text-base font-bold text-red-600">{formatVND(remainingDebt)}</span>
      </div>

      {value.paidAmount > 0 && (
        <Field label="Hình thức phần trả trước">
          <Segmented<'transfer' | 'cash'>
            ariaLabel="Hình thức thanh toán"
            value={value.method}
            onChange={(method) => patch({ method })}
            options={[
              { value: 'transfer', label: 'Chuyển khoản' },
              { value: 'cash', label: 'Tiền mặt' },
            ]}
          />
        </Field>
      )}

      <FieldRow>
        <DatePickerField
          label="Ngày ghi nợ"
          required
          mode="past"
          max={today}
          value={value.purchasedAt}
          onChange={(purchasedAt) => patch({ purchasedAt })}
        />
        <Field label="Hạn hẹn trả (tùy chọn)" htmlFor={fid('due')}>
          <Input
            id={fid('due')}
            type="date"
            min={value.purchasedAt}
            value={value.debtDueDate}
            onChange={(e) => patch({ debtDueDate: e.target.value })}
          />
        </Field>
      </FieldRow>

      <Field label="Ghi chú" htmlFor={fid('note')}>
        <Textarea
          id={fid('note')}
          rows={2}
          value={value.notes}
          onChange={(e) => patch({ notes: e.target.value })}
          placeholder="VD: Khách hẹn cuối tháng chuyển khoản..."
        />
      </Field>
    </div>
  );
}
