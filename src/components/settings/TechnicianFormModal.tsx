import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Sparkles } from 'lucide-react';
import { Modal, ModalActions } from '../ui/Modal';
import { FormErrorBanner } from '../ui/FormErrorBanner';
import {
  Button,
  Field,
  FieldRow,
  Input,
  MoneyInput,
  NumberInput,
  Segmented,
} from '../ui/form';
import { useToast } from '../ui/Toast';
import type {
  CommissionRule,
  ServiceCategory,
  Technician,
  TechnicianPayType,
} from '../../types/models';
import {
  formatCommissionRule,
  PAY_TYPE_LABELS,
  SUGGESTED_COMMISSION_RULES,
} from '../../utils/commission';
import {
  CATEGORY_LABELS,
  generateId,
  normalizeVietnamese,
} from '../../utils/format';
import { getFriendlyErrorMessage } from '../../utils/errors';

const ORDERED_CATEGORIES: ServiceCategory[] = [
  'nail',
  'hair_wash',
  'skincare',
  'acne_treatment',
  'lash',
  'hair_removal',
  'filler_botox',
  'other',
];

interface TechnicianFormModalProps {
  open: boolean;
  onClose: () => void;
  initial?: Technician;
  existingTechnicians: Technician[];
  onSave: (tech: Technician) => Promise<void>;
}

export function TechnicianFormModal({
  open,
  onClose,
  initial,
  existingTechnicians,
  onSave,
}: TechnicianFormModalProps) {
  const { showToast } = useToast();
  const uid = useId();
  const prevOpenRef = useRef(false);
  const isEditing = Boolean(initial);

  const [name, setName] = useState('');
  const [role, setRole] = useState('KTV Chăm sóc da');
  const [payType, setPayType] = useState<TechnicianPayType>('commission_only');
  const [baseSalary, setBaseSalary] = useState(0);
  const [rules, setRules] = useState<Partial<Record<ServiceCategory, CommissionRule>>>({});
  const [commissionPerSession, setCommissionPerSession] = useState(0);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    const justOpened = open && !prevOpenRef.current;
    prevOpenRef.current = open;
    if (!justOpened) return;

    if (initial) {
      setName(initial.name);
      setRole(initial.role || '');
      setPayType(initial.payType || 'commission_only');
      setBaseSalary(initial.baseSalary || 0);
      setRules(initial.commissionRules ? { ...initial.commissionRules } : {});
      setCommissionPerSession(initial.commissionPerSession || 0);
    } else {
      setName('');
      setRole('');
      setPayType('commission_only');
      setBaseSalary(0);
      setRules({});
      setCommissionPerSession(0);
    }
    setFormError('');
  }, [open, initial]);

  const applySuggested = (targetPayType: TechnicianPayType) => {
    setRules({ ...SUGGESTED_COMMISSION_RULES[targetPayType] });
    showToast(`Đã điền mức gợi ý (${PAY_TYPE_LABELS[targetPayType]})`, 'info');
  };

  const clearAllRules = () => {
    setRules({});
  };

  const hasAnyRule = ORDERED_CATEGORIES.some((cat) => (rules[cat]?.value || 0) > 0);

  const setRuleMode = (cat: ServiceCategory, mode: 'percent' | 'fixed') => {
    setRules((prev) => {
      const current = prev[cat];
      return {
        ...prev,
        [cat]: {
          mode,
          value: current?.mode === mode ? current.value : 0,
        },
      };
    });
  };

  const setRuleValue = (cat: ServiceCategory, value: number) => {
    setRules((prev) => {
      const mode = prev[cat]?.mode || 'percent';
      const capped = mode === 'percent' ? Math.min(100, Math.max(0, value)) : Math.max(0, value);
      return {
        ...prev,
        [cat]: { mode, value: capped },
      };
    });
  };

  const fail = (msg: string) => {
    setFormError(msg);
    showToast(msg, 'error');
  };

  const handleSubmit = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (saving) return;
    setFormError('');

    const cleanName = name.trim();
    if (!cleanName) {
      return fail('Vui lòng nhập tên Kỹ thuật viên.');
    }
    const duplicate = existingTechnicians.some(
      (t) =>
        t.id !== initial?.id &&
        normalizeVietnamese(t.name) === normalizeVietnamese(cleanName)
    );
    if (duplicate) {
      return fail(`Đã có KTV tên "${cleanName}". Hãy đặt tên khác để thống kê không bị gộp.`);
    }

    // Chỉ giữ các quy tắc có giá trị > 0
    const cleanedRules: Partial<Record<ServiceCategory, CommissionRule>> = {};
    for (const cat of ORDERED_CATEGORIES) {
      const r = rules[cat];
      if (r && r.value > 0) {
        cleanedRules[cat] = { mode: r.mode, value: Math.round(r.value) };
      }
    }

    const cleanRole = role.trim();
    const nextTech: Technician = {
      id: initial?.id || generateId('ktv'),
      name: cleanName,
      payType,
      active: initial ? initial.active : true,
      ...(cleanRole ? { role: cleanRole } : {}),
      ...(payType === 'base_salary' && baseSalary > 0 ? { baseSalary } : {}),
      ...(Object.keys(cleanedRules).length > 0 ? { commissionRules: cleanedRules } : {}),
      ...(commissionPerSession > 0 ? { commissionPerSession } : {}),
    };

    setSaving(true);
    try {
      await onSave(nextTech);
      onClose();
    } catch (err) {
      fail(getFriendlyErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const fid = (k: string) => `${uid}-${k}`;

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={saving}
      title={isEditing ? `Cập nhật KTV: ${initial?.name}` : 'Thêm Kỹ thuật viên mới'}
      footer={
        <div className="space-y-2">
          <FormErrorBanner message={formError} />
          <ModalActions>
            <Button variant="outline" onClick={onClose} disabled={saving}>
              Hủy
            </Button>
            <Button loading={saving} onClick={() => handleSubmit()}>
              {isEditing ? 'Lưu thay đổi' : 'Thêm KTV'}
            </Button>
          </ModalActions>
        </div>
      }
    >
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <FieldRow>
          <Field label="Tên KTV" htmlFor={fid('name')} required>
            <Input
              id={fid('name')}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (formError) setFormError('');
              }}
              placeholder="VD: KTV Lan"
            />
          </Field>
          <Field label="Chuyên môn" htmlFor={fid('role')}>
            <Input
              id={fid('role')}
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="VD: Nail, Mặt, Gội..."
            />
          </Field>
        </FieldRow>

        <Field
          label="Chế độ lương"
          hint={
            payType === 'commission_only'
              ? 'Không lương cứng: KTV hưởng % hoặc tiền công/lần cao hơn.'
              : 'Có lương cứng: % chia sẻ doanh thu thấp hơn theo thỏa thuận.'
          }
        >
          <Segmented<TechnicianPayType>
            ariaLabel="Chế độ lương KTV"
            value={payType}
            onChange={(next) => setPayType(next)}
            options={[
              { value: 'commission_only', label: 'Không lương cứng' },
              { value: 'base_salary', label: 'Có lương cứng' },
            ]}
          />
        </Field>

        {payType === 'base_salary' && (
          <Field
            label="Lương cứng / tháng (VNĐ, tùy chọn)"
            htmlFor={fid('salary')}
            hint="Dùng tham khảo đối chiếu tổng thu nhập của KTV."
          >
            <MoneyInput
              id={fid('salary')}
              value={baseSalary}
              onValueChange={setBaseSalary}
              placeholder="VD: 5.000.000"
            />
          </Field>
        )}

        {/* Quy tắc chia sẻ doanh thu theo nhóm dịch vụ */}
        <div className="p-3 rounded-2xl bg-spa-cream/70 border border-spa-border space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-bold text-spa-plum flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-spa-rose-deep shrink-0" />
                <span>Chia sẻ doanh thu theo nhóm dịch vụ (tùy chọn)</span>
              </p>
              <p className="text-[11px] text-spa-muted mt-0.5">
                Không bắt buộc nhập. Nhóm nào nhập sẽ tính chia sẻ, để trống sẽ tính là không chia sẻ (0đ).
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {hasAnyRule && (
                <Button size="sm" variant="ghost" onClick={clearAllRules}>
                  Xóa hết
                </Button>
              )}
              <Button
                size="sm"
                variant="soft"
                onClick={() => applySuggested(payType)}
              >
                Điền mức gợi ý
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            {ORDERED_CATEGORIES.map((cat) => {
              const rule = rules[cat];
              const mode = rule?.mode || 'percent';
              const val = rule?.value || 0;
              return (
                <div
                  key={cat}
                  className="p-2.5 rounded-xl bg-white border border-spa-border space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-spa-plum truncate">
                      {CATEGORY_LABELS[cat]}
                    </span>
                    {val > 0 && (
                      <span className="text-xs font-bold text-emerald-700 shrink-0">
                        {formatCommissionRule({ mode, value: val })}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-[120px_1fr] gap-2 items-center">
                    <Segmented<'percent' | 'fixed'>
                      ariaLabel={`Cách tính cho ${CATEGORY_LABELS[cat]}`}
                      value={mode}
                      onChange={(m) => setRuleMode(cat, m)}
                      options={[
                        { value: 'percent', label: '%' },
                        { value: 'fixed', label: 'VNĐ/lần' },
                      ]}
                    />
                    {mode === 'percent' ? (
                      <NumberInput
                        value={val}
                        onValueChange={(v) => setRuleValue(cat, v)}
                        placeholder="VD: 40"
                        aria-label={`Phần trăm ${CATEGORY_LABELS[cat]}`}
                      />
                    ) : (
                      <MoneyInput
                        value={val}
                        onValueChange={(v) => setRuleValue(cat, v)}
                        placeholder="VD: 70.000"
                        aria-label={`Tiền cố định ${CATEGORY_LABELS[cat]}`}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <Field
          label="Mức tour mặc định / buổi (nếu nhóm chưa cài)"
          htmlFor={fid('fallback')}
          hint="Áp dụng dự phòng cho các nhóm dịch vụ để trống ở trên."
        >
          <MoneyInput
            id={fid('fallback')}
            value={commissionPerSession}
            onValueChange={setCommissionPerSession}
            placeholder="0"
          />
        </Field>
      </form>
    </Modal>
  );
}
