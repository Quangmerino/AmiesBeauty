import { useEffect, useId, useState, type FormEvent } from 'react';
import { Modal, ModalActions } from '../ui/Modal';
import { FormErrorBanner } from '../ui/FormErrorBanner';
import { DatePickerField } from '../ui/DateTimePicker';
import {
  Button,
  Field,
  FieldRow,
  Input,
  MoneyInput,
  Segmented,
  Select,
  ToggleChip,
} from '../ui/form';
import { useToast } from '../ui/Toast';
import { useApp } from '../../store/AppContext';
import type {
  Customer,
  PaymentType,
  ServiceCategory,
  ServiceTemplate,
  SpaProduct,
  Technician,
} from '../../types/models';
import { CATEGORY_LABELS, formatVND, normalizeVietnamese } from '../../utils/format';
import { getFriendlyErrorMessage } from '../../utils/errors';

type SaleType = 'single_service' | 'product';

interface QuickSaleModalProps {
  open: boolean;
  onClose: () => void;
  customers: Customer[];
  services: ServiceTemplate[];
  products?: SpaProduct[];
  technicians?: Technician[];
  onSave: (input: {
    type: Exclude<PaymentType, 'package'>;
    serviceCategory?: ServiceCategory;
    itemName: string;
    amount: number;
    method: 'cash' | 'transfer';
    paidAt: string;
    customerId?: string;
    customerName?: string;
    technicianName?: string;
    note?: string;
  }) => Promise<void>;
}

const AMOUNT_PRESETS = [
  { label: '200k', value: 200_000 },
  { label: '350k', value: 350_000 },
  { label: '500k', value: 500_000 },
  { label: '1tr', value: 1_000_000 },
];

const MIN_AMOUNT = 1_000;

export function QuickSaleModal({
  open,
  onClose,
  customers,
  services,
  products = [],
  technicians = [],
  onSave,
}: QuickSaleModalProps) {
  const { showToast } = useToast();
  const { today } = useApp();
  const ids = {
    item: useId(),
    category: useId(),
    amount: useId(),
    customer: useId(),
    tech: useId(),
    note: useId(),
  };

  const [type, setType] = useState<SaleType>('single_service');
  const [serviceCategory, setServiceCategory] = useState<ServiceCategory>('skincare');
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [formError, setFormError] = useState('');
  const [itemName, setItemName] = useState('');
  const [amount, setAmount] = useState(0);
  /** Người dùng đã tự sửa số tiền → không tự điền giá đè lên nữa */
  const [amountTouched, setAmountTouched] = useState(false);
  const [method, setMethod] = useState<'cash' | 'transfer'>('transfer');
  const [paidAt, setPaidAt] = useState(today);
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [technicianName, setTechnicianName] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const activeTechs = technicians.filter((t) => t.active);

  useEffect(() => {
    if (!open) return;
    setType('single_service');
    setServiceCategory('skincare');
    setCategoryTouched(false);
    setItemName('');
    setAmount(0);
    setAmountTouched(false);
    setMethod('transfer');
    setPaidAt(today);
    setCustomerId('');
    setCustomerName('');
    setTechnicianName(activeTechs[0]?.name || '');
    setNote('');
    setFormError('');
    // Chỉ reset khi mở modal
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handlePickCustomer = (id: string) => {
    setCustomerId(id);
    const found = customers.find((c) => c.id === id);
    // Chọn lại "Khách lẻ" phải xóa tên khách cũ (L23)
    setCustomerName(found?.fullName ?? '');
  };

  const handleChangeType = (next: SaleType) => {
    if (next === type) return;
    setType(next);
    setItemName('');
    setAmount(0);
    setAmountTouched(false);
    setCategoryTouched(false);
    setFormError('');
  };

  const findSuggestedPrice = (name: string): number | null => {
    const key = normalizeVietnamese(name);
    if (!key) return null;
    if (type === 'single_service') {
      const tpl = services.find((s) => normalizeVietnamese(s.name) === key);
      if (tpl && tpl.defaultPrice > 0) {
        return tpl.defaultSessions > 1
          ? Math.round(tpl.defaultPrice / tpl.defaultSessions)
          : tpl.defaultPrice;
      }
      return null;
    }
    const prod = products.find((p) => normalizeVietnamese(p.name) === key);
    return prod && prod.price > 0 ? prod.price : null;
  };

  const handleItemChange = (name: string) => {
    setItemName(name);
    if (type === 'single_service' && !categoryTouched) {
      const key = normalizeVietnamese(name);
      const matched = services.find((s) => normalizeVietnamese(s.name) === key);
      if (matched) setServiceCategory(matched.category);
    }
    if (amountTouched) return;
    const price = findSuggestedPrice(name);
    if (price !== null) setAmount(price);
  };

  const handleAmountChange = (value: number) => {
    setAmount(value);
    setAmountTouched(true);
  };

  const fail = (msg: string) => {
    setFormError(msg);
    showToast(msg, 'error');
  };

  const handleSubmit = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (saving) return;
    setFormError('');
    if (!itemName.trim()) {
      fail(
        type === 'single_service'
          ? 'Vui lòng nhập tên dịch vụ lẻ.'
          : 'Vui lòng nhập hoặc chọn tên sản phẩm.'
      );
      return;
    }
    if (!Number.isInteger(amount) || amount < MIN_AMOUNT) {
      fail(`Số tiền phải là số nguyên từ ${formatVND(MIN_AMOUNT)} trở lên.`);
      return;
    }
    if (!paidAt) {
      fail('Vui lòng chọn ngày thu tiền.');
      return;
    }
    if (paidAt > today) {
      fail('Ngày thu không được ở tương lai.');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        type,
        serviceCategory: type === 'single_service' ? serviceCategory : undefined,
        itemName: itemName.trim(),
        amount,
        method,
        paidAt,
        customerId: customerId || undefined,
        customerName: customerName.trim() || 'Khách lẻ',
        technicianName: technicianName.trim() || undefined,
        note: note.trim() || undefined,
      });
      onClose();
    } catch (err) {
      fail(getFriendlyErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const dirty = Boolean(itemName.trim() || note.trim() || amountTouched);

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={saving}
      confirmCloseMessage={dirty && !saving ? 'Bỏ phiếu thu đang nhập?' : undefined}
      title="Thu nhanh (Dịch vụ lẻ / Mỹ phẩm)"
      footer={
        <div className="space-y-2">
          <FormErrorBanner message={formError} />
          <ModalActions>
            <Button variant="outline" onClick={onClose} disabled={saving}>
              Hủy
            </Button>
            <Button variant="success" onClick={() => handleSubmit()} loading={saving}>
              {saving ? 'Đang lưu...' : 'Ghi nhận thu'}
            </Button>
          </ModalActions>
        </div>
      }
    >
      <form id="quick-sale-form" noValidate onSubmit={handleSubmit} className="space-y-4">
        <Segmented<SaleType>
          ariaLabel="Loại khoản thu"
          value={type}
          onChange={handleChangeType}
          options={[
            { value: 'single_service', label: 'Dịch vụ làm lẻ' },
            { value: 'product', label: 'Bán mỹ phẩm' },
          ]}
        />

        <Field
          label={type === 'single_service' ? 'Tên dịch vụ lẻ' : 'Tên sản phẩm / mỹ phẩm'}
          htmlFor={ids.item}
          required
          hint="Gõ đúng tên trong danh mục để tự điền giá."
        >
          <Input
            id={ids.item}
            list={type === 'single_service' ? 'amies-quick-services' : 'amies-quick-products'}
            value={itemName}
            onChange={(e) => handleItemChange(e.target.value)}
            placeholder={
              type === 'single_service'
                ? 'VD: Lấy nhân mụn lẻ, Gội đầu dưỡng sinh...'
                : 'Chọn từ danh mục hoặc nhập tên mỹ phẩm...'
            }
            autoComplete="off"
          />
          {type === 'single_service' ? (
            <datalist id="amies-quick-services">
              {services.map((s) => (
                <option key={s.id} value={s.name} />
              ))}
            </datalist>
          ) : (
            <datalist id="amies-quick-products">
              {products.map((p) => (
                <option key={p.id} value={p.name} />
              ))}
            </datalist>
          )}
        </Field>

        {type === 'single_service' && (
          <Field
            label="Nhóm dịch vụ (tính % chia sẻ KTV)"
            htmlFor={ids.category}
          >
            <Select
              id={ids.category}
              value={serviceCategory}
              onChange={(e) => {
                setServiceCategory(e.target.value as ServiceCategory);
                setCategoryTouched(true);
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

        <Field
          label="Số tiền (VNĐ)"
          htmlFor={ids.amount}
          required
          hint={amount > 0 ? `= ${formatVND(amount)}` : 'Tối thiểu 1.000đ'}
        >
          <MoneyInput
            id={ids.amount}
            value={amount}
            onValueChange={handleAmountChange}
            className="font-semibold"
          />
          <div className="flex flex-wrap gap-2 pt-1">
            {AMOUNT_PRESETS.map((p) => (
              <ToggleChip
                key={p.value}
                active={amount === p.value}
                onClick={() => handleAmountChange(p.value)}
              >
                {p.label}
              </ToggleChip>
            ))}
          </div>
        </Field>

        <DatePickerField
          label="Ngày thu"
          required
          mode="past"
          max={today}
          value={paidAt}
          onChange={setPaidAt}
        />

        <Field label="Phương thức">
          <Segmented<'cash' | 'transfer'>
            ariaLabel="Phương thức thanh toán"
            value={method}
            onChange={setMethod}
            options={[
              { value: 'transfer', label: 'Chuyển khoản' },
              { value: 'cash', label: 'Tiền mặt' },
            ]}
          />
        </Field>

        <FieldRow>
          <Field label="Khách hàng (tùy chọn)" htmlFor={ids.customer}>
            <Select
              id={ids.customer}
              value={customerId}
              onChange={(e) => handlePickCustomer(e.target.value)}
            >
              <option value="">-- Khách lẻ --</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="KTV / Người bán" htmlFor={ids.tech}>
            {activeTechs.length > 0 ? (
              <Select
                id={ids.tech}
                value={technicianName}
                onChange={(e) => setTechnicianName(e.target.value)}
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
                id={ids.tech}
                value={technicianName}
                onChange={(e) => setTechnicianName(e.target.value)}
                placeholder="VD: KTV Lan"
              />
            )}
          </Field>
        </FieldRow>

        <Field label="Ghi chú" htmlFor={ids.note}>
          <Input
            id={ids.note}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ghi chú thêm..."
          />
        </Field>
      </form>
    </Modal>
  );
}
