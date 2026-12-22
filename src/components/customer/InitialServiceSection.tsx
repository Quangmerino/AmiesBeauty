import { useId, useState } from 'react';
import { CheckCircle2, CreditCard, Wallet } from 'lucide-react';
import { CurrencyHelper } from '../ui/CurrencyHelper';
import { DatePickerField } from '../ui/DateTimePicker';
import {
  CheckboxRow,
  Field,
  FieldRow,
  Input,
  MoneyInput,
  NumberInput,
  Segmented,
  Select,
} from '../ui/form';
import type {
  ServiceCategory,
  ServiceTemplate,
  SpaProduct,
  Technician,
} from '../../types/models';
import { CATEGORY_LABELS, formatVND } from '../../utils/format';
import {
  findSuggestedServiceItem,
  type InitialServiceDraft,
  type InitialServiceMode,
} from '../../utils/initialService';

interface InitialServiceSectionProps {
  value: InitialServiceDraft;
  onChange: (next: InitialServiceDraft) => void;
  services: ServiceTemplate[];
  products: SpaProduct[];
  technicians: Technician[];
  today: string;
  onClearError?: () => void;
}

export function InitialServiceSection({
  value,
  onChange,
  services,
  products,
  technicians,
  today,
  onClearError,
}: InitialServiceSectionProps) {
  const uid = useId();
  const [priceTouched, setPriceTouched] = useState(false);
  const [categoryTouched, setCategoryTouched] = useState(false);

  const activeTechs = technicians.filter((t) => t.active);
  const fid = (name: string) => `${uid}-${name}`;

  const patch = (partial: Partial<InitialServiceDraft>) => {
    onClearError?.();
    onChange({ ...value, ...partial });
  };

  const handleModeChange = (nextMode: InitialServiceMode) => {
    if (nextMode === value.mode) return;
    onClearError?.();
    setPriceTouched(false);
    setCategoryTouched(false);

    if (nextMode === 'package' && services.length > 0) {
      const first = services[0];
      const nextPrice = first.defaultPrice;
      onChange({
        ...value,
        mode: nextMode,
        selectedTemplateId: first.id,
        serviceName: first.name,
        category: first.category,
        totalSessions: first.defaultSessions,
        cycleDays: first.defaultCycleDays,
        totalPrice: nextPrice,
        paidAmount: nextPrice,
        paidTouched: false,
      });
      return;
    }

    onChange({
      ...value,
      mode: nextMode,
      selectedTemplateId: '',
      serviceName: '',
      totalPrice: 0,
      paidAmount: 0,
      paidTouched: false,
    });
  };

  const handleTemplateSelect = (id: string) => {
    onClearError?.();
    const tpl = services.find((s) => s.id === id);
    if (!tpl) {
      patch({ selectedTemplateId: '' });
      return;
    }
    const nextPrice = tpl.defaultPrice;
    onChange({
      ...value,
      selectedTemplateId: tpl.id,
      serviceName: tpl.name,
      category: tpl.category,
      totalSessions: tpl.defaultSessions,
      cycleDays: tpl.defaultCycleDays,
      totalPrice: nextPrice,
      paidAmount: value.paidTouched ? Math.min(value.paidAmount, nextPrice) : nextPrice,
    });
  };

  const handleNameChange = (name: string) => {
    onClearError?.();
    const matched = findSuggestedServiceItem(name, value.mode, services, products);
    const next: InitialServiceDraft = { ...value, serviceName: name };

    if (matched) {
      if (value.mode === 'single_service' && !categoryTouched) {
        next.category = matched.category;
      }
      if (!priceTouched && matched.price > 0) {
        next.totalPrice = matched.price;
        if (!value.paidTouched) {
          next.paidAmount = matched.price;
        }
      }
    }
    onChange(next);
  };

  const handleTotalPriceChange = (nextPrice: number) => {
    setPriceTouched(true);
    onClearError?.();
    onChange({
      ...value,
      totalPrice: nextPrice,
      paidAmount: value.paidTouched ? value.paidAmount : nextPrice,
    });
  };

  const handlePaidAmountChange = (nextPaid: number) => {
    onClearError?.();
    onChange({
      ...value,
      paidAmount: nextPaid,
      paidTouched: true,
    });
  };

  const remainingDebt = Math.max(0, value.totalPrice - value.paidAmount);
  const paidOverTotal = value.paidAmount > value.totalPrice;
  const showTechnicianField =
    value.mode === 'single_service' ||
    value.mode === 'product' ||
    (value.mode === 'package' && value.doFirstSessionNow);

  return (
    <div className="min-w-0 space-y-3.5">
      <Field label="Loại dịch vụ hôm nay">
        <Segmented<InitialServiceMode>
          ariaLabel="Loại dịch vụ hôm nay"
          value={value.mode}
          onChange={handleModeChange}
          options={[
            { value: 'single_service', label: 'Dịch vụ lẻ' },
            { value: 'package', label: 'Gói liệu trình' },
            { value: 'product', label: 'Mỹ phẩm' },
          ]}
        />
      </Field>

      {value.mode === 'package' && services.length > 0 && (
        <Field label="Chọn nhanh từ danh mục dịch vụ" htmlFor={fid('tpl')}>
          <Select
            id={fid('tpl')}
            value={value.selectedTemplateId}
            onChange={(e) => handleTemplateSelect(e.target.value)}
          >
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.defaultSessions} buổi • {formatVND(s.defaultPrice)})
              </option>
            ))}
            <option value="">-- Tự nhập tên gói --</option>
          </Select>
        </Field>
      )}

      <Field
        label={
          value.mode === 'product'
            ? 'Tên sản phẩm / mỹ phẩm'
            : value.mode === 'package'
              ? 'Tên gói dịch vụ'
              : 'Tên dịch vụ sử dụng hôm nay'
        }
        htmlFor={fid('name')}
        hint={
          value.mode !== 'package'
            ? 'Chọn từ danh mục gợi ý để tự điền giá hoặc gõ tên tự do'
            : undefined
        }
      >
        <Input
          id={fid('name')}
          list={value.mode !== 'package' ? fid('suggestions') : undefined}
          value={value.serviceName}
          onChange={(e) => handleNameChange(e.target.value)}
          placeholder={
            value.mode === 'product'
              ? 'VD: Serum B5 phục hồi...'
              : value.mode === 'package'
                ? 'VD: Triệt lông nách Diode Laser'
                : 'VD: Lấy nhân mụn, Gội đầu dưỡng sinh, Làm Nail...'
          }
          autoComplete="off"
        />
        {value.mode === 'single_service' && (
          <datalist id={fid('suggestions')}>
            {services.map((s) => (
              <option key={s.id} value={s.name} />
            ))}
          </datalist>
        )}
        {value.mode === 'product' && (
          <datalist id={fid('suggestions')}>
            {products.map((p) => (
              <option key={p.id} value={p.name} />
            ))}
          </datalist>
        )}
      </Field>

      {value.mode !== 'product' && (
        <Field label="Nhóm dịch vụ" htmlFor={fid('cat')}>
          <Select
            id={fid('cat')}
            value={value.category}
            onChange={(e) => {
              setCategoryTouched(true);
              patch({ category: e.target.value as ServiceCategory });
            }}
          >
            {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
      )}

      {value.mode === 'package' && (
        <>
          <FieldRow>
            <Field label="Tổng số buổi" htmlFor={fid('sessions')} required>
              <NumberInput
                id={fid('sessions')}
                value={value.totalSessions}
                onValueChange={(v) => patch({ totalSessions: v })}
              />
            </Field>
            <Field label="Chu kỳ nhắc (ngày)" htmlFor={fid('cycle')} required>
              <NumberInput
                id={fid('cycle')}
                value={value.cycleDays}
                onValueChange={(v) => patch({ cycleDays: v })}
              />
            </Field>
          </FieldRow>

          <div className="px-3 py-1 rounded-xl bg-white border border-spa-border">
            <CheckboxRow
              checked={value.doFirstSessionNow}
              onChange={(checked) => patch({ doFirstSessionNow: checked })}
            >
              <span className="font-semibold">Khách làm luôn buổi #1 hôm nay</span>
              <span className="block text-xs text-spa-muted mt-0.5">
                Tự trừ 1 buổi và hẹn buổi tiếp theo sau {Math.max(1, value.cycleDays)} ngày.
              </span>
            </CheckboxRow>
          </div>
        </>
      )}

      <FieldRow>
        <Field label="Giá tiền (VNĐ)" htmlFor={fid('total')}>
          <MoneyInput
            id={fid('total')}
            value={value.totalPrice}
            onValueChange={handleTotalPriceChange}
            placeholder="VD: 500.000"
          />
        </Field>
        <Field
          label="Khách đã trả (VNĐ)"
          htmlFor={fid('paid')}
          error={paidOverTotal ? 'Không được lớn hơn giá tiền.' : null}
        >
          <MoneyInput
            id={fid('paid')}
            value={value.paidAmount}
            onValueChange={handlePaidAmountChange}
            invalid={paidOverTotal}
            placeholder="0"
          />
        </Field>
      </FieldRow>

      {value.totalPrice > 0 && (
        <CurrencyHelper
          amount={value.paidAmount}
          showAmount={false}
          presets={[
            { label: 'Chưa trả', value: 0 },
            { label: '50%', value: Math.round(value.totalPrice / 2 / 1000) * 1000 },
            { label: 'Đóng đủ', value: value.totalPrice },
          ]}
          onSelect={handlePaidAmountChange}
        />
      )}

      {/* Tóm tắt tự động: Thu nhập / Công nợ */}
      {value.totalPrice > 0 && !paidOverTotal && (
        <>
          {remainingDebt === 0 ? (
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="break-words">Đã đóng đủ → tự động cộng thống kê thu nhập</span>
              </span>
              <span className="font-bold text-emerald-700 shrink-0">
                +{formatVND(value.paidAmount)}
              </span>
            </div>
          ) : value.paidAmount > 0 ? (
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 space-y-1 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-medium text-emerald-800 min-w-0">
                  <Wallet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="break-words">Ghi vào thống kê thu nhập</span>
                </span>
                <span className="font-bold text-emerald-700 shrink-0">+{formatVND(value.paidAmount)}</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-medium text-red-800 min-w-0">
                  <CreditCard className="w-3.5 h-3.5 text-red-500 shrink-0" />
                  <span className="break-words">Tự động tạo công nợ còn lại</span>
                </span>
                <span className="font-bold text-red-600 shrink-0">{formatVND(remainingDebt)}</span>
              </div>
            </div>
          ) : (
            <div className="p-2.5 rounded-xl bg-red-50/80 border border-red-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-red-800 min-w-0">
                <CreditCard className="w-4 h-4 text-red-500 shrink-0" />
                <span className="break-words">Chưa thanh toán → tự động tạo công nợ</span>
              </span>
              <span className="font-bold text-red-600 shrink-0">{formatVND(remainingDebt)}</span>
            </div>
          )}
        </>
      )}

      {value.paidAmount > 0 && (
        <Field label="Hình thức thanh toán">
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

      <DatePickerField
        label="Ngày sử dụng"
        required
        mode="past"
        max={today}
        value={value.date}
        onChange={(date) => patch({ date })}
      />

      {showTechnicianField && (
        <Field
          label={value.mode === 'product' ? 'Người bán (tùy chọn)' : 'KTV thực hiện (tùy chọn)'}
          htmlFor={fid('tech')}
        >
          {activeTechs.length > 0 ? (
            <Select
              id={fid('tech')}
              value={value.technicianName}
              onChange={(e) => patch({ technicianName: e.target.value })}
            >
              <option value="">-- Chọn KTV --</option>
              {activeTechs.map((t) => (
                <option key={t.id} value={t.name}>
                  {t.name}
                </option>
              ))}
            </Select>
          ) : (
            <Input
              id={fid('tech')}
              value={value.technicianName}
              onChange={(e) => patch({ technicianName: e.target.value })}
              placeholder="VD: KTV Lan"
            />
          )}
        </Field>
      )}

      {remainingDebt > 0 && value.totalPrice > 0 && (
        <Field label="Hạn hẹn trả nợ (tùy chọn)" htmlFor={fid('due')}>
          <Input
            id={fid('due')}
            type="date"
            min={value.date}
            value={value.debtDueDate}
            onChange={(e) => patch({ debtDueDate: e.target.value })}
          />
        </Field>
      )}

      <Field label="Ghi chú dịch vụ / thanh toán (tùy chọn)" htmlFor={fid('note')}>
        <Input
          id={fid('note')}
          value={value.notes}
          onChange={(e) => patch({ notes: e.target.value })}
          placeholder="VD: Ưu đãi khách mới, hẹn cuối tháng thanh toán nốt..."
        />
      </Field>
    </div>
  );
}
