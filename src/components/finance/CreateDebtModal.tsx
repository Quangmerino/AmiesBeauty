import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { Search, UserPlus } from 'lucide-react';
import { Modal, ModalActions } from '../ui/Modal';
import { FormErrorBanner } from '../ui/FormErrorBanner';
import { DebtFieldsSection } from './DebtFieldsSection';
import {
  Button,
  Field,
  FieldRow,
  Input,
  Segmented,
  Select,
} from '../ui/form';
import { useToast } from '../ui/Toast';
import { useApp } from '../../store/AppContext';
import type { Customer, CustomerPackage } from '../../types/models';
import {
  buildDebtRecords,
  createEmptyDebtDraft,
  validateDebtDraft,
  type DebtDraft,
} from '../../utils/debt';
import {
  formatVND,
  generateId,
  normalizePhone,
  normalizeVietnamese,
} from '../../utils/format';
import { getFriendlyErrorMessage } from '../../utils/errors';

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
  const [debtDraft, setDebtDraft] = useState<DebtDraft>(() =>
    createEmptyDebtDraft(today)
  );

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
    setDebtDraft(createEmptyDebtDraft(today));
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

  const dirty = Boolean(
    debtDraft.title.trim() ||
      debtDraft.notes.trim() ||
      debtDraft.totalPrice > 0 ||
      debtDraft.paidAmount > 0 ||
      newName.trim() ||
      newPhone.trim() ||
      debtDraft.debtDueDate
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
      if (trimmedName.length < 2) {
        return fail('Vui lòng nhập họ tên khách hàng (ít nhất 2 ký tự).');
      }
      const cleanedPhone = normalizePhone(newPhone);
      if (cleanedPhone.length >= 9) {
        const existingByPhone = customers.find(
          (c) => normalizePhone(c.phone) === cleanedPhone
        );
        if (
          existingByPhone &&
          !window.confirm(
            `SĐT này đã thuộc về khách "${existingByPhone.fullName}". Bạn vẫn muốn tạo hồ sơ khách mới?`
          )
        ) {
          return;
        }
      }
      targetCustomerName = trimmedName;
    } else if (!targetCustomerId) {
      return fail('Vui lòng chọn khách hàng cần ghi công nợ.');
    }

    const debtErr = validateDebtDraft(debtDraft, today);
    if (debtErr) return fail(debtErr);

    setSaving(true);
    try {
      let createdCustomer: Customer | undefined;
      if (customerMode === 'new') {
        const now = new Date().toISOString();
        createdCustomer = {
          id: generateId('cust'),
          fullName: newName.trim(),
          phone: newPhone.trim(),
          skinConditions: [],
          pathologyNotes: '',
          treatmentProtocol: '',
          createdAt: now,
          updatedAt: now,
        };
        targetCustomerId = createdCustomer.id;
        targetCustomerName = createdCustomer.fullName;
      }

      const { pkg, initialPayment, remainingDebt } = buildDebtRecords(
        targetCustomerId,
        debtDraft,
        services,
        products
      );

      if (createdCustomer) {
        await saveCustomer({
          ...createdCustomer, lastVisitDate: initialPayment ? pkg.purchasedAt : undefined,
        }, {
          kind: 'package_or_debt', pkg, initialPayment, remainingDebt, paidAmount: pkg.paidAmount,
        });
      } else {
        await savePackage(pkg, initialPayment);
      }
      showToast(
        `Đã tạo công nợ ${formatVND(remainingDebt)} cho ${targetCustomerName}`,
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
                        {c.fullName}
                        {c.phone ? ` (${c.phone})` : ''}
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
                  <Field label="Số điện thoại (tùy chọn)" htmlFor={fid('new-phone')}>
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

        <DebtFieldsSection
          value={debtDraft}
          onChange={setDebtDraft}
          services={services}
          products={products}
          today={today}
          onClearError={() => {
            if (formError) setFormError('');
          }}
        />
      </form>
    </Modal>
  );
}
