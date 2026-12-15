import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Modal, ModalActions } from '../ui/Modal';
import { CurrencyHelper } from '../ui/CurrencyHelper';
import { FormErrorBanner } from '../ui/FormErrorBanner';
import { DatePickerField } from '../ui/DateTimePicker';
import {
  Button,
  CheckboxRow,
  Field,
  FieldRow,
  Input,
  MoneyInput,
  NumberInput,
  Segmented,
  Select,
} from '../ui/form';
import { useToast } from '../ui/Toast';
import type {
  CustomerPackage,
  ServiceCategory,
  ServiceTemplate,
  Technician,
} from '../../types/models';
import { CATEGORY_LABELS, addDaysISO, formatVND, generateId, todayISO } from '../../utils/format';
import { getFriendlyErrorMessage } from '../../utils/errors';

interface PackageFormModalProps {
  open: boolean;
  onClose: () => void;
  customerId: string;
  services: ServiceTemplate[];
  technicians?: Technician[];
  initial?: CustomerPackage | null;
  onSave: (
    pkg: CustomerPackage,
    initialPayment?: { amount: number; method: 'cash' | 'transfer'; paidAt: string; note?: string },
    initialSession?: { technicianName?: string; skinStatusNote?: string }
  ) => Promise<void>;
}

interface PackageValues {
  selectedTemplateId: string;
  serviceName: string;
  category: ServiceCategory;
  cycleDays: number;
  totalSessions: number;
  totalPrice: number;
  paidAmount: number;
  method: 'cash' | 'transfer';
  purchasedAt: string;
  expiresAt: string;
  nextDueDate: string;
  doFirstSessionNow: boolean;
  firstTechName: string;
  notes: string;
}

function buildInitialValues(
  initial: CustomerPackage | null | undefined,
  services: ServiceTemplate[],
  defaultTech: string
): PackageValues {
  const today = todayISO();
  if (initial) {
    const notDone = initial.usedSessions < initial.totalSessions;
    return {
      selectedTemplateId: '',
      serviceName: initial.serviceName,
      category: initial.category,
      cycleDays: initial.cycleDays,
      totalSessions: initial.totalSessions,
      totalPrice: initial.totalPrice,
      paidAmount: initial.paidAmount,
      method: 'transfer',
      purchasedAt: initial.purchasedAt,
      expiresAt: initial.expiresAt || '',
      // L3: gói chưa xong mà thiếu ngày hẹn → đề xuất hôm nay + chu kỳ
      nextDueDate:
        initial.nextDueDate || (notDone ? addDaysISO(today, Math.max(1, initial.cycleDays)) : ''),
      doFirstSessionNow: false,
      firstTechName: '',
      notes: initial.notes || '',
    };
  }
  const first = services[0];
  return {
    selectedTemplateId: first?.id || '',
    serviceName: first?.name || '',
    category: first?.category || 'hair_removal',
    cycleDays: first?.defaultCycleDays || 25,
    totalSessions: first?.defaultSessions || 10,
    totalPrice: first?.defaultPrice ?? 1500000,
    paidAmount: first?.defaultPrice ?? 1500000,
    method: 'transfer',
    purchasedAt: today,
    expiresAt: '',
    nextDueDate: today,
    // Mặc định KHÔNG tự trừ buổi #1 — người dùng chủ động tích nếu làm luôn hôm nay
    doFirstSessionNow: false,
    firstTechName: defaultTech,
    notes: '',
  };
}

export function PackageFormModal({
  open,
  onClose,
  customerId,
  services,
  technicians = [],
  initial,
  onSave,
}: PackageFormModalProps) {
  const { showToast } = useToast();
  const uid = useId();
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [formError, setFormError] = useState('');
  const [serviceName, setServiceName] = useState('');
  const [category, setCategory] = useState<ServiceCategory>('hair_removal');
  const [cycleDays, setCycleDays] = useState(25);
  const [totalSessions, setTotalSessions] = useState(10);
  const [totalPrice, setTotalPrice] = useState(1500000);
  const [paidAmount, setPaidAmount] = useState(1500000);
  const [method, setMethod] = useState<'cash' | 'transfer'>('transfer');
  const [purchasedAt, setPurchasedAt] = useState(todayISO());
  const [expiresAt, setExpiresAt] = useState('');
  const [nextDueDate, setNextDueDate] = useState(todayISO());
  const [doFirstSessionNow, setDoFirstSessionNow] = useState(false);
  const [firstTechName, setFirstTechName] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const isEditing = Boolean(initial);
  const activeTechs = technicians.filter((t) => t.active);
  const wasOpenRef = useRef(false);
  const snapshotRef = useRef('');

  // H3: chỉ reset khi modal vừa mở (false → true)
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const v = buildInitialValues(initial, services, activeTechs[0]?.name || '');
      setFormError('');
      setSelectedTemplateId(v.selectedTemplateId);
      setServiceName(v.serviceName);
      setCategory(v.category);
      setCycleDays(v.cycleDays);
      setTotalSessions(v.totalSessions);
      setTotalPrice(v.totalPrice);
      setPaidAmount(v.paidAmount);
      setMethod(v.method);
      setPurchasedAt(v.purchasedAt);
      setExpiresAt(v.expiresAt);
      setNextDueDate(v.nextDueDate);
      setDoFirstSessionNow(v.doFirstSessionNow);
      setFirstTechName(v.firstTechName);
      setNotes(v.notes);
      snapshotRef.current = JSON.stringify(v);
    }
    wasOpenRef.current = open;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const currentValues: PackageValues = {
    selectedTemplateId,
    serviceName,
    category,
    cycleDays,
    totalSessions,
    totalPrice,
    paidAmount,
    method,
    purchasedAt,
    expiresAt,
    nextDueDate,
    doFirstSessionNow,
    firstTechName,
    notes,
  };
  const isDirty = open && JSON.stringify(currentValues) !== snapshotRef.current;

  // Khi sửa: gói sẽ còn buổi hay đã xong theo tổng buổi mới
  const editWillBeDone = initial ? initial.usedSessions >= totalSessions : false;
  const showNextDueField = isEditing && !editWillBeDone;

  // L3: tăng số buổi cho gói đã xong → tự đề xuất ngày hẹn tiếp theo (hôm nay + chu kỳ)
  const handleSessionsChange = (value: number) => {
    setTotalSessions(value);
    if (initial && initial.usedSessions < value && !nextDueDate) {
      setNextDueDate(addDaysISO(todayISO(), Math.max(1, cycleDays || initial.cycleDays)));
    }
  };

  const handleTemplateChange = (id: string) => {
    setSelectedTemplateId(id);
    const tpl = services.find((s) => s.id === id);
    if (tpl) {
      setServiceName(tpl.name);
      setCategory(tpl.category);
      setCycleDays(tpl.defaultCycleDays);
      setTotalSessions(tpl.defaultSessions);
      setTotalPrice(tpl.defaultPrice);
      setPaidAmount(tpl.defaultPrice);
    }
  };

  const fail = (msg: string) => {
    setFormError(msg);
    showToast(msg, 'error');
  };

  const handleSubmit = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (saving) return;
    setFormError('');
    if (!serviceName.trim()) return fail('Vui lòng nhập tên gói dịch vụ.');
    if (!purchasedAt) return fail('Vui lòng chọn ngày mua gói.');
    if (!Number.isInteger(totalSessions) || totalSessions < 1)
      return fail('Tổng số buổi phải là số nguyên từ 1 trở lên.');
    if (!Number.isInteger(cycleDays) || cycleDays < 1)
      return fail('Chu kỳ nhắc phải là số nguyên từ 1 ngày trở lên.');
    if (!Number.isFinite(totalPrice) || totalPrice < 0) return fail('Tổng giá gói không hợp lệ.');
    if (expiresAt && expiresAt < purchasedAt)
      return fail('Hạn sử dụng không được trước ngày mua gói.');

    if (initial) {
      // S5/H4: không cho hạ giá thấp hơn số đã thu
      if (totalPrice < initial.paidAmount) {
        return fail(
          `Giá gói không được thấp hơn số đã thanh toán (${formatVND(initial.paidAmount)}). Hãy xóa bớt phiếu thu trước.`
        );
      }
      // L2: không cho hạ tổng buổi thấp hơn số đã dùng
      if (totalSessions < initial.usedSessions) {
        return fail(
          `Tổng số buổi không được nhỏ hơn số buổi đã làm (${initial.usedSessions}). Hãy hoàn tác bớt buổi trước.`
        );
      }
      if (!editWillBeDone && !nextDueDate) {
        return fail('Vui lòng chọn ngày hẹn buổi tiếp theo.');
      }
    } else if (paidAmount < 0 || paidAmount > totalPrice) {
      return fail('Số tiền thanh toán trước phải từ 0 đến tổng giá gói.');
    }

    setSaving(true);
    try {
      const safeSessions = Math.max(1, Math.round(totalSessions));
      const safeCycle = Math.max(1, Math.round(cycleDays));
      const safePrice = Math.max(0, Math.round(totalPrice));

      if (initial) {
        const isDone = initial.usedSessions >= safeSessions;
        const updatedPkg: CustomerPackage = {
          ...initial,
          serviceName: serviceName.trim(),
          category,
          cycleDays: safeCycle,
          totalSessions: safeSessions,
          totalPrice: safePrice,
          purchasedAt,
          expiresAt: expiresAt || undefined,
          nextDueDate: isDone ? undefined : nextDueDate,
          status: initial.status === 'paused' ? 'paused' : isDone ? 'completed' : 'active',
          notes: notes.trim() || undefined,
        };
        await onSave(updatedPkg);
        onClose();
        return;
      }

      const safePaid = Math.min(safePrice, Math.max(0, Math.round(paidAmount)));
      const usedNow = doFirstSessionNow ? 1 : 0;
      const isDoneImmediately = usedNow >= safeSessions;
      const computedNextDue = isDoneImmediately
        ? undefined
        : doFirstSessionNow
          ? addDaysISO(purchasedAt, safeCycle)
          : purchasedAt;

      const pkg: CustomerPackage = {
        id: generateId('pkg'),
        customerId,
        serviceName: serviceName.trim(),
        category,
        cycleDays: safeCycle,
        totalSessions: safeSessions,
        usedSessions: usedNow,
        totalPrice: safePrice,
        paidAmount: safePaid,
        purchasedAt,
        expiresAt: expiresAt || undefined,
        nextDueDate: computedNextDue,
        status: isDoneImmediately ? 'completed' : 'active',
        notes: notes.trim() || undefined,
      };
      await onSave(
        pkg,
        safePaid > 0
          ? { amount: safePaid, method, paidAt: purchasedAt, note: 'Thanh toán khi mở gói' }
          : undefined,
        doFirstSessionNow
          ? {
              technicianName: firstTechName.trim() || undefined,
              skinStatusNote: 'Thực hiện buổi #1 ngay khi mở gói.',
            }
          : undefined
      );
      onClose();
    } catch (err) {
      fail(getFriendlyErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const fid = (name: string) => `${uid}-${name}`;
  const priceTooLow = Boolean(initial && totalPrice < initial.paidAmount);
  const sessionsTooLow = Boolean(initial && totalSessions < initial.usedSessions);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? 'Chỉnh sửa gói dịch vụ' : 'Thêm gói dịch vụ mới'}
      busy={saving}
      confirmCloseMessage={isDirty ? 'Bạn có thay đổi chưa lưu. Đóng và bỏ các thay đổi này?' : undefined}
      footer={
        <div className="space-y-2">
          <FormErrorBanner message={formError} />
          <ModalActions>
            <Button variant="outline" onClick={onClose} disabled={saving}>
              Hủy
            </Button>
            <Button onClick={() => handleSubmit()} loading={saving}>
              {saving ? 'Đang lưu...' : isEditing ? 'Lưu thay đổi' : 'Tạo gói'}
            </Button>
          </ModalActions>
        </div>
      }
    >
      <form id="package-form" noValidate onSubmit={handleSubmit} className="space-y-4">
        {!isEditing && services.length > 0 && (
          <Field label="Chọn nhanh từ danh mục dịch vụ" htmlFor={fid('tpl')}>
            <Select
              id={fid('tpl')}
              value={selectedTemplateId}
              onChange={(e) => handleTemplateChange(e.target.value)}
            >
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.defaultSessions} buổi)
                </option>
              ))}
              <option value="">-- Tự nhập tên dịch vụ --</option>
            </Select>
          </Field>
        )}

        <Field label="Tên gói dịch vụ" htmlFor={fid('name')} required>
          <Input
            id={fid('name')}
            value={serviceName}
            onChange={(e) => setServiceName(e.target.value)}
            placeholder="VD: Triệt lông nách Diode Laser"
          />
        </Field>

        <Field label="Nhóm dịch vụ" htmlFor={fid('cat')}>
          <Select
            id={fid('cat')}
            value={category}
            onChange={(e) => setCategory(e.target.value as ServiceCategory)}
          >
            {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </Select>
        </Field>

        <DatePickerField
          label="Ngày mua gói"
          required
          mode="past"
          max={todayISO()}
          value={purchasedAt}
          onChange={setPurchasedAt}
        />

        <FieldRow>
          <Field
            label="Tổng số buổi"
            htmlFor={fid('sessions')}
            required
            error={
              sessionsTooLow && initial
                ? `Đã làm ${initial.usedSessions} buổi — không thể nhỏ hơn.`
                : null
            }
            hint={initial ? `Đã làm ${initial.usedSessions} buổi` : undefined}
          >
            <NumberInput
              id={fid('sessions')}
              value={totalSessions}
              onValueChange={handleSessionsChange}
              invalid={sessionsTooLow}
            />
          </Field>
          <Field label="Chu kỳ nhắc (ngày)" htmlFor={fid('cycle')} required>
            <NumberInput id={fid('cycle')} value={cycleDays} onValueChange={setCycleDays} />
          </Field>
        </FieldRow>

        <Field
          label="Tổng giá gói (VNĐ)"
          htmlFor={fid('price')}
          required
          error={
            priceTooLow && initial
              ? `Không được thấp hơn số đã thanh toán (${formatVND(initial.paidAmount)}).`
              : null
          }
          hint={initial ? `Đã thanh toán ${formatVND(initial.paidAmount)}` : undefined}
        >
          <MoneyInput
            id={fid('price')}
            value={totalPrice}
            onValueChange={setTotalPrice}
            invalid={priceTooLow}
          />
        </Field>

        {showNextDueField && (
          <DatePickerField
            label="Ngày hẹn buổi tiếp theo"
            required
            mode="future"
            value={nextDueDate}
            onChange={setNextDueDate}
          />
        )}

        {!isEditing && (
          <>
            <Field
              label="Đã thanh toán trước"
              htmlFor={fid('paid')}
              error={paidAmount > totalPrice ? 'Không được lớn hơn tổng giá gói.' : null}
            >
              <MoneyInput
                id={fid('paid')}
                value={paidAmount}
                onValueChange={setPaidAmount}
                invalid={paidAmount > totalPrice}
              />
              <CurrencyHelper
                amount={paidAmount}
                showAmount={false}
                presets={[
                  { label: 'Chưa trả', value: 0 },
                  { label: '50%', value: Math.round(totalPrice / 2 / 1000) * 1000 },
                  { label: 'Đóng đủ', value: totalPrice },
                ]}
                onSelect={setPaidAmount}
              />
            </Field>

            {paidAmount > 0 && (
              <Field label="Hình thức thanh toán">
                <Segmented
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

            <div className="px-3 py-1 rounded-xl bg-spa-cream border border-spa-border space-y-2">
              <CheckboxRow checked={doFirstSessionNow} onChange={setDoFirstSessionNow}>
                <span className="font-semibold">Khách làm luôn buổi #1 hôm nay</span>
                <span className="block text-xs text-spa-muted mt-0.5">
                  Tự trừ 1 buổi và hẹn buổi sau sau {Math.max(1, cycleDays)} ngày.
                </span>
              </CheckboxRow>

              {doFirstSessionNow && (
                <div className="pb-2">
                  <Field label="KTV thực hiện buổi #1 (tùy chọn)" htmlFor={fid('tech')}>
                    {activeTechs.length > 0 ? (
                      <Select
                        id={fid('tech')}
                        value={firstTechName}
                        onChange={(e) => setFirstTechName(e.target.value)}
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
                        value={firstTechName}
                        onChange={(e) => setFirstTechName(e.target.value)}
                        placeholder="VD: KTV Lan"
                      />
                    )}
                  </Field>
                </div>
              )}
            </div>
          </>
        )}

        <Field
          label="Hạn sử dụng gói (tùy chọn)"
          htmlFor={fid('exp')}
          error={expiresAt && purchasedAt && expiresAt < purchasedAt ? 'Hạn sử dụng phải sau ngày mua.' : null}
        >
          <Input
            id={fid('exp')}
            type="date"
            value={expiresAt}
            min={purchasedAt || undefined}
            onChange={(e) => setExpiresAt(e.target.value)}
            invalid={Boolean(expiresAt && purchasedAt && expiresAt < purchasedAt)}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setExpiresAt(addDaysISO(purchasedAt || todayISO(), 180))}
            >
              +6 tháng
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setExpiresAt(addDaysISO(purchasedAt || todayISO(), 365))}
            >
              +12 tháng
            </Button>
            {expiresAt && (
              <Button size="sm" variant="ghost" onClick={() => setExpiresAt('')}>
                Bỏ hạn
              </Button>
            )}
          </div>
        </Field>

        <Field label="Ghi chú gói" htmlFor={fid('notes')}>
          <Input
            id={fid('notes')}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ghi chú ưu đãi, cam kết..."
          />
        </Field>
      </form>
    </Modal>
  );
}
