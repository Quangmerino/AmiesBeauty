import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '../ui/Modal';
import type {
  CustomerPackage,
  ServiceCategory,
  ServiceTemplate,
} from '../../types/models';
import {
  CATEGORY_LABELS,
  addDaysISO,
  generateId,
  todayISO,
} from '../../utils/format';

interface PackageFormModalProps {
  open: boolean;
  onClose: () => void;
  customerId: string;
  services: ServiceTemplate[];
  onSave: (
    pkg: CustomerPackage,
    initialPayment?: { amount: number; method: 'cash' | 'transfer'; paidAt: string; note?: string }
  ) => Promise<void>;
}

export function PackageFormModal({
  open,
  onClose,
  customerId,
  services,
  onSave,
}: PackageFormModalProps) {
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [serviceName, setServiceName] = useState('');
  const [category, setCategory] = useState<ServiceCategory>('hair_removal');
  const [cycleDays, setCycleDays] = useState(25);
  const [totalSessions, setTotalSessions] = useState(10);
  const [totalPrice, setTotalPrice] = useState(1500000);
  const [paidAmount, setPaidAmount] = useState(1500000);
  const [method, setMethod] = useState<'cash' | 'transfer'>('transfer');
  const [purchasedAt, setPurchasedAt] = useState(todayISO());
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const first = services[0];
    if (first) {
      setSelectedTemplateId(first.id);
      setServiceName(first.name);
      setCategory(first.category);
      setCycleDays(first.defaultCycleDays);
      setTotalSessions(first.defaultSessions);
      setTotalPrice(first.defaultPrice);
      setPaidAmount(first.defaultPrice);
    } else {
      setSelectedTemplateId('');
      setServiceName('');
    }
    setPurchasedAt(todayISO());
    setNotes('');
  }, [open, services]);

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

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!serviceName.trim()) return;
    setSaving(true);
    try {
      const safePaid = Math.min(totalPrice, Math.max(0, paidAmount));
      const pkg: CustomerPackage = {
        id: generateId('pkg'),
        customerId,
        serviceName: serviceName.trim(),
        category,
        cycleDays: Math.max(1, cycleDays),
        totalSessions: Math.max(1, totalSessions),
        usedSessions: 0,
        totalPrice: Math.max(0, totalPrice),
        paidAmount: safePaid,
        purchasedAt,
        nextDueDate: addDaysISO(purchasedAt, Math.max(1, cycleDays)),
        status: 'active',
        notes: notes.trim() || undefined,
      };
      await onSave(
        pkg,
        safePaid > 0
          ? { amount: safePaid, method, paidAt: purchasedAt, note: 'Thanh toán khi mở gói' }
          : undefined
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Thêm gói dịch vụ mới">
      <form onSubmit={handleSubmit} className="space-y-3.5">
        {services.length > 0 && (
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Chọn nhanh từ danh mục dịch vụ
            </label>
            <select
              value={selectedTemplateId}
              onChange={(e) => handleTemplateChange(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border text-sm bg-white focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
            >
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.defaultSessions} buổi)
                </option>
              ))}
              <option value="">-- Tự nhập tên dịch vụ --</option>
            </select>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-spa-plum mb-1">
            Tên gói dịch vụ <span className="text-red-500">*</span>
          </label>
          <input
            required
            value={serviceName}
            onChange={(e) => setServiceName(e.target.value)}
            placeholder="VD: Triệt lông nách Diode Laser"
            className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Nhóm dịch vụ
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ServiceCategory)}
              className="w-full px-3 py-2.5 rounded-xl border border-spa-border text-sm bg-white"
            >
              {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Ngày mua gói
            </label>
            <input
              type="date"
              value={purchasedAt}
              onChange={(e) => setPurchasedAt(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-spa-border text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Tổng số buổi
            </label>
            <input
              type="number"
              min={1}
              value={totalSessions}
              onChange={(e) => setTotalSessions(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Chu kỳ nhắc (ngày)
            </label>
            <input
              type="number"
              min={1}
              value={cycleDays}
              onChange={(e) => setCycleDays(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Tổng giá gói (VNĐ)
            </label>
            <input
              type="number"
              min={0}
              step={50000}
              value={totalPrice}
              onChange={(e) => setTotalPrice(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Đã thanh toán trước
            </label>
            <input
              type="number"
              min={0}
              max={totalPrice}
              step={50000}
              value={paidAmount}
              onChange={(e) => setPaidAmount(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-spa-plum mb-1">
            Hình thức thanh toán
          </label>
          <div className="grid grid-cols-2 gap-2">
            {(['transfer', 'cash'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMethod(m)}
                className={`py-2 rounded-xl text-xs font-semibold border transition-colors ${
                  method === m
                    ? 'bg-spa-rose-soft border-spa-rose text-spa-rose-deep'
                    : 'bg-white border-spa-border text-spa-muted'
                }`}
              >
                {m === 'transfer' ? 'Chuyển khoản' : 'Tiền mặt'}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-spa-plum mb-1">
            Ghi chú gói
          </label>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ghi chú ưu đãi, cam kết..."
            className="w-full px-3.5 py-2 rounded-xl border border-spa-border text-sm"
          />
        </div>

        <div className="flex gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-spa-border text-sm font-medium text-spa-muted"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-spa-rose to-spa-rose-deep text-white text-sm font-semibold shadow-soft disabled:opacity-60"
          >
            {saving ? 'Đang lưu...' : 'Tạo gói dịch vụ'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
