import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { Search, UserPlus } from 'lucide-react';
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
  Textarea,
} from '../ui/form';
import { useToast } from '../ui/Toast';
import { useApp } from '../../store/AppContext';
import type {
  Customer,
  CustomerPackage,
  ServiceCategory,
  ServiceTemplate,
  SpaProduct,
} from '../../types/models';
import {
  formatVND,
  generateId,
  isValidVNPhone,
  normalizePhone,
  normalizeVietnamese,
} from '../../utils/format';
import { getFriendlyErrorMessage } from '../../utils/errors';

type DebtCategory = 'single_service' | 'product' | 'other';
type CustomerMode = 'existing' | 'new';

interface CreateDebtModalProps {
  open: boolean;
  onClose: () => void;
  defaultCustomerId?: string;
  onCreated?: (pkg: CustomerPackage) => void;
}

export function CreateDebtModal({
  open,
  onClose,
  defaultCustomerId,
  onCreated,
}: CreateDebtModalProps) {
  const {
    customers,
    services,
    products,
    today,
    saveCustomer,
    savePackage,
  } = useApp();
  const { showToast } = useToast();
  const uid = useId();
  const prevOpenRef = useRef(false);

  const [customerMode, setCustomerMode] = useState<CustomerMode>('existing');
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');

  const [debtType, setDebtType] = useState<DebtCategory>('single_service');
  const [title, setTitle] = useState('');
  const [totalPrice, setTotalPrice] = useState(0);
  const [paidAmount, setPaidAmount] = useState(0);
  const [amountTouched, setAmountTouched] = useState(false);
  const [method, setMethod] = useState<'transfer' | 'cash'>('transfer');
  const [purchasedAt, setPurchasedAt] = useState(today);
  const [debtDueDate, setDebtDueDate] = useState('');
  const [notes, setNotes] = useState('');

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    const justOpened = open && !prevOpenRef.current;
    prevOpenRef.current = open;
    if (!justOpened) return;

    setCustomerMode('existing');
    setCustomerSearch('');
    setCustomerId(defaultCustomerId || '');
    setNewName('');
    setNewPhone('');
    setDebtType('single_service');
    setTitle('');
    setTotalPrice(0);
    setPaidAmount(0);
    setAmountTouched(false);
    setMethod('transfer');
    setPurchasedAt(today);
    setDebtDueDate('');
    setNotes('');
    setFormError('');
  }, [open, defaultCustomerId, today]);

  const filteredCustomers = useMemo(() => {
    const q = normalizeVietnamese(customerSearch);
    const digits = normalizePhone(customerSearch);
    const list = customers.filter((c) => {
      if (!q && !digits) return true;
      const matchName = q ? normalizeVietnamese(c.fullName).includes(q) : false;
      const matchPhone = digits ? normalizePhone(c.phone).includes(digits) : false;
      return matchName || matchPhone;
    });
    if (customerId) {
      const selected = customers.find((c) => c.id === customerId);
      if (selected && !list.some((c) => c.id === selected.id)) {
        return [selected, ...list];
      }
    }
    return list.slice(0, 60);
  }, [customers, customerSearch, customerId]);

  const findSuggested = (
    name: string,
    kind: DebtCategory
  ): { price: number; category: ServiceCategory } | null => {
    const norm = normalizeVietnamese(name);
    if (!norm) return null;
    if (kind === 'single_service') {
      const s: ServiceTemplate | undefined = services.find(
        (x) => normalizeVietnamese(x.name) === norm
      );
      return s ? { price: s.defaultPrice, category: s.category } : null;
    }
    if (kind === 'product') {
      const p: SpaProduct | undefined = products.find(
        (x) => normalizeVietnamese(x.name) === norm
      );
      return p ? { price: p.price, category: 'other' } : null;
    }
    return null;
  };

  const handleDebtTypeChange = (next: DebtCategory) => {
    setDebtType(next);
    setTitle('');
    if (!amountTouched) setTotalPrice(0);
    setFormError('');
  };

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (formError) setFormError('');
    if (amountTouched) return;
    const found = findSuggested(val, debtType);
    if (found && found.price > 0) {
      setTotalPrice(found.price);
    }
  };

  const remainingDebt = Math.max(0, totalPrice - paidAmount);
  const dirty = Boolean(
    title.trim() ||
      notes.trim() ||
      totalPrice > 0 ||
      paidAmount > 0 ||
      newName.trim() ||
      newPhone.trim() ||
      debtDueDate
  );

  const fail = (msg: string) => {
    setFormError(msg);
    showToast(msg, 'error');
  };

  const handleSubmit = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (saving) return;
    setFormError('');

    let targetCustomerId = customerId;
    let targetCustomerName =
      customers.find((c) => c.id === customerId)?.fullName || '';

    if (customerMode === 'new') {
      const trimmedName = newName.trim();
      const cleanedPhone = normalizePhone(newPhone);
      if (trimmedName.length < 2) {
        return fail('Vui lòng nhập họ tên khách hàng (ít nhất 2 ký tự).');
      }
      if (!isValidVNPhone(cleanedPhone)) {
        return fail('Số điện thoại không hợp lệ (cần 10–11 số, bắt đầu bằng 0).');
      }
      const existingByPhone = customers.find(
        (c) => normalizePhone(c.phone) === cleanedPhone
      );
      if (existingByPhone) {
        return fail(
          `SĐT này đã thuộc về khách "${existingByPhone.fullName}". Hãy chuyển sang tab Chọn khách có sẵn.`
        );
      }
      targetCustomerName = trimmedName;
    } else if (!targetCustomerId) {
      return fail('Vui lòng chọn khách hàng cần ghi công nợ.');
    }

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      return fail('Vui lòng nhập nội dung khoản nợ (VD: Serum B5, Làm Nail...).');
    }
    if (!Number.isInteger(totalPrice) || totalPrice < 1000) {
      return fail('Tổng số tiền phải từ 1.000đ trở lên.');
    }
    if (!Number.isInteger(paidAmount) || paidAmount < 0) {
      return fail('Số tiền đã trả trước không hợp lệ.');
    }
    if (paidAmount >= totalPrice) {
      return fail('Số tiền đã trả trước phải nhỏ hơn tổng tiền để còn công nợ.');
    }
    if (!purchasedAt) {
      return fail('Vui lòng chọn ngày ghi nợ.');
    }
    if (purchasedAt > today) {
      return fail('Ngày ghi nợ không được ở tương lai.');
    }
    if (debtDueDate && debtDueDate < purchasedAt) {
      return fail('Hạn hẹn trả phải từ ngày ghi nợ trở đi.');
    }

    setSaving(true);
    try {
      if (customerMode === 'new') {
        const now = new Date().toISOString();
        const createdCustomer: Customer = {
          id: generateId('cust'),
          fullName: newName.trim(),
          phone: normalizePhone(newPhone),
          skinConditions: [],
          pathologyNotes: '',
          treatmentProtocol: '',
          createdAt: now,
          updatedAt: now,
        };
        await saveCustomer(createdCustomer);
        targetCustomerId = createdCustomer.id;
        targetCustomerName = createdCustomer.fullName;
      }

      const matched = findSuggested(cleanTitle, debtType);
      const pkg: CustomerPackage = {
        id: generateId('debt'),
        customerId: targetCustomerId,
        kind: 'debt',
        serviceName: cleanTitle,
        category: matched?.category || 'other',
        cycleDays: 0,
        totalSessions: 1,
        usedSessions: 1,
        totalPrice,
        paidAmount,
        purchasedAt,
        debtDueDate: debtDueDate || undefined,
        status: 'completed',
        notes: notes.trim() || undefined,
      };

      const initialPayment =
        paidAmount > 0
          ? {
              amount: paidAmount,
              method,
              paidAt: purchasedAt,
              note: `Trả trước khi ghi nợ: ${cleanTitle}`,
            }
          : undefined;

      await savePackage(pkg, initialPayment);
      showToast(
        `Đã tạo công nợ ${formatVND(totalPrice - paidAmount)} cho ${targetCustomerName}`,
        'success'
      );
      onCreated?.(pkg);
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
      busy={saving}
      confirmCloseMessage={
        dirty && !saving ? 'Bạn có thông tin công nợ chưa lưu. Đóng cửa sổ này?' : undefined
      }
      title="Tạo công nợ mới"
      footer={
        <div className="space-y-2">
          <FormErrorBanner message={formError} />
          <ModalActions>
            <Button variant="outline" onClick={onClose} disabled={saving}>
              Hủy
            </Button>
            <Button loading={saving} onClick={() => handleSubmit()}>
              Lưu công nợ
            </Button>
          </ModalActions>
        </div>
      }
    >
      <form id={fid('form')} noValidate onSubmit={handleSubmit} className="space-y-4">
        {/* Chọn khách hàng */}
        {!defaultCustomerId && (
          <div className="space-y-2.5">
            <Segmented<CustomerMode>
              ariaLabel="Chế độ chọn khách hàng"
              value={customerMode}
              onChange={(m) => {
                setCustomerMode(m);
                setFormError('');
              }}
              options={[
                { value: 'existing', label: 'Khách có sẵn' },
                { value: 'new', label: '+ Khách mới' },
              ]}
            />

            {customerMode === 'existing' ? (
              <div className="space-y-2 p-3 rounded-2xl bg-spa-cream/70 border border-spa-border">
                <Field label="Tìm nhanh khách hàng" htmlFor={fid('cust-search')}>
                  <Input
                    id={fid('cust-search')}
                    leftIcon={<Search className="w-4 h-4" />}
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="Gõ tên hoặc SĐT khách..."
                  />
                </Field>
                <Field label="Khách hàng" htmlFor={fid('cust-select')} required>
                  <Select
                    id={fid('cust-select')}
                    value={customerId}
                    onChange={(e) => {
                      setCustomerId(e.target.value);
                      if (formError) setFormError('');
                    }}
                  >
                    <option value="">-- Chọn khách hàng --</option>
                    {filteredCustomers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.fullName} ({c.phone})
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            ) : (
              <div className="space-y-3 p-3 rounded-2xl bg-spa-cream/70 border border-spa-border">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-spa-plum">
                  <UserPlus className="w-4 h-4 text-spa-rose" />
                  <span>Tạo nhanh hồ sơ khách hàng mới</span>
                </div>
                <FieldRow>
                  <Field label="Họ tên" htmlFor={fid('new-name')} required>
                    <Input
                      id={fid('new-name')}
                      value={newName}
                      onChange={(e) => {
                        setNewName(e.target.value);
                        if (formError) setFormError('');
                      }}
                      placeholder="VD: Chị Lan"
                    />
                  </Field>
                  <Field label="Số điện thoại" htmlFor={fid('new-phone')} required>
                    <Input
                      id={fid('new-phone')}
                      type="tel"
                      inputMode="tel"
                      value={newPhone}
                      onChange={(e) => {
                        setNewPhone(e.target.value);
                        if (formError) setFormError('');
                      }}
                      placeholder="09..."
                    />
                  </Field>
                </FieldRow>
              </div>
            )}
          </div>
        )}

        {/* Loại khoản nợ */}
        <Field label="Loại khoản nợ">
          <Segmented<DebtCategory>
            ariaLabel="Loại khoản nợ"
            value={debtType}
            onChange={handleDebtTypeChange}
            options={[
              { value: 'single_service', label: 'Dịch vụ lẻ' },
              { value: 'product', label: 'Mỹ phẩm' },
              { value: 'other', label: 'Nợ khác' },
            ]}
          />
        </Field>

        {/* Nội dung khoản nợ */}
        <Field
          label="Nội dung khoản nợ"
          htmlFor={fid('title')}
          required
          hint={
            debtType !== 'other'
              ? 'Có thể chọn từ gợi ý hoặc gõ nội dung tự do'
              : undefined
          }
        >
          <Input
            id={fid('title')}
            list={debtType !== 'other' ? fid('suggestions') : undefined}
            value={title}
            onChange={(e) => handleTitleChange(e.target.value)}
            placeholder={
              debtType === 'product'
                ? 'VD: Serum B5 phục hồi'
                : debtType === 'single_service'
                  ? 'VD: Gội đầu dưỡng sinh / Làm Nail'
                  : 'VD: Nợ cũ / Tiền cọc còn thiếu'
            }
          />
          {debtType === 'single_service' && (
            <datalist id={fid('suggestions')}>
              {services.map((s) => (
                <option key={s.id} value={s.name} />
              ))}
            </datalist>
          )}
          {debtType === 'product' && (
            <datalist id={fid('suggestions')}>
              {products.map((p) => (
                <option key={p.id} value={p.name} />
              ))}
            </datalist>
          )}
        </Field>

        {/* Tổng tiền & Trả trước */}
        <FieldRow>
          <Field label="Tổng tiền (VNĐ)" htmlFor={fid('total')} required>
            <MoneyInput
              id={fid('total')}
              value={totalPrice}
              onValueChange={(v) => {
                setTotalPrice(v);
                setAmountTouched(true);
                if (formError) setFormError('');
              }}
              placeholder="VD: 500.000"
            />
          </Field>
          <Field label="Đã trả trước" htmlFor={fid('paid')}>
            <MoneyInput
              id={fid('paid')}
              value={paidAmount}
              onValueChange={(v) => {
                setPaidAmount(v);
                if (formError) setFormError('');
              }}
              placeholder="0"
            />
          </Field>
        </FieldRow>

        <div className="p-3 rounded-2xl bg-red-50/70 border border-red-200/80 flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-red-800">Số tiền ghi nợ còn lại</span>
          <span className="text-base font-bold text-red-600">{formatVND(remainingDebt)}</span>
        </div>

        {paidAmount > 0 && (
          <Field label="Hình thức phần trả trước">
            <Segmented<'transfer' | 'cash'>
              ariaLabel="Hình thức thanh toán"
              value={method}
              onChange={setMethod}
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
            value={purchasedAt}
            onChange={(d) => {
              setPurchasedAt(d);
              if (formError) setFormError('');
            }}
          />
          <Field label="Hạn hẹn trả (tùy chọn)" htmlFor={fid('due')}>
            <Input
              id={fid('due')}
              type="date"
              min={purchasedAt}
              value={debtDueDate}
              onChange={(e) => setDebtDueDate(e.target.value)}
            />
          </Field>
        </FieldRow>

        <Field label="Ghi chú" htmlFor={fid('note')}>
          <Textarea
            id={fid('note')}
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="VD: Khách hẹn cuối tháng chuyển khoản..."
          />
        </Field>
      </form>
    </Modal>
  );
}
