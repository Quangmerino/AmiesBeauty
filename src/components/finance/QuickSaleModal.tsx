import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '../ui/Modal';
import { CurrencyHelper } from '../ui/CurrencyHelper';
import { FormErrorBanner } from '../ui/FormErrorBanner';
import { useToast } from '../ui/Toast';
import type {
  Customer,
  PaymentType,
  ServiceTemplate,
  SpaProduct,
  Technician,
} from '../../types/models';
import { todayISO } from '../../utils/format';
import { getFriendlyErrorMessage } from '../../utils/errors';

interface QuickSaleModalProps {
  open: boolean;
  onClose: () => void;
  customers: Customer[];
  services: ServiceTemplate[];
  products?: SpaProduct[];
  technicians?: Technician[];
  onSave: (input: {
    type: Exclude<PaymentType, 'package'>;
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
  const [type, setType] = useState<'single_service' | 'product'>('single_service');
  const [formError, setFormError] = useState('');
  const [itemName, setItemName] = useState('');
  const [amount, setAmount] = useState(300000);
  const [method, setMethod] = useState<'cash' | 'transfer'>('transfer');
  const [paidAt, setPaidAt] = useState(todayISO());
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [technicianName, setTechnicianName] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const activeTechs = technicians.filter((t) => t.active);

  useEffect(() => {
    if (!open) return;
    setType('single_service');
    setItemName('');
    setAmount(300000);
    setMethod('transfer');
    setPaidAt(todayISO());
    setCustomerId('');
    setCustomerName('');
    setTechnicianName(activeTechs[0]?.name || '');
    setNote('');
    setFormError('');
  }, [open]);

  const handlePickCustomer = (id: string) => {
    setCustomerId(id);
    const found = customers.find((c) => c.id === id);
    if (found) setCustomerName(found.fullName);
  };

  const handlePickItem = (name: string) => {
    setItemName(name);
    if (type === 'single_service') {
      const tpl = services.find((s) => s.name === name);
      if (tpl && tpl.defaultPrice > 0) {
        const singlePrice =
          tpl.defaultSessions > 1
            ? Math.round(tpl.defaultPrice / tpl.defaultSessions)
            : tpl.defaultPrice;
        setAmount(singlePrice);
      }
    } else {
      const prod = products.find((p) => p.name === name);
      if (prod && prod.price > 0) {
        setAmount(prod.price);
      }
    }
  };

  const handleSubmit = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    setFormError('');
    if (!itemName.trim()) {
      const msg =
        type === 'single_service'
          ? 'Vui lòng nhập tên dịch vụ lẻ.'
          : 'Vui lòng nhập hoặc chọn tên sản phẩm.';
      setFormError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!amount || amount <= 0) {
      const msg = 'Vui lòng nhập số tiền lớn hơn 0.';
      setFormError(msg);
      showToast(msg, 'error');
      return;
    }
    if (!paidAt) {
      const msg = 'Vui lòng chọn ngày thu tiền.';
      setFormError(msg);
      showToast(msg, 'error');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        type,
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
      title="Thu nhanh (Dịch vụ lẻ / Mỹ phẩm)"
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
              className="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold shadow-soft disabled:opacity-60"
            >
              {saving ? 'Đang lưu...' : 'Ghi nhận thu tiền'}
            </button>
          </div>
        </div>
      }
    >
      <form id="quick-sale-form" noValidate onSubmit={handleSubmit} className="space-y-3.5">
        <div className="grid grid-cols-2 gap-2">
          {[
            { key: 'single_service', label: 'Dịch vụ làm lẻ' },
            { key: 'product', label: 'Bán mỹ phẩm' },
          ].map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setType(opt.key as 'single_service' | 'product')}
              className={`py-2.5 rounded-xl text-xs font-semibold border transition-colors ${
                type === opt.key
                  ? 'bg-spa-rose text-white border-spa-rose-deep'
                  : 'bg-white text-spa-muted border-spa-border'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div>
          <label className="block text-xs font-semibold text-spa-plum mb-1">
            {type === 'single_service' ? 'Tên dịch vụ lẻ' : 'Tên sản phẩm / mỹ phẩm'}{' '}
            <span className="text-red-500">*</span>
          </label>
          <input
            required
            list={type === 'single_service' ? 'amies-quick-services' : 'amies-quick-products'}
            value={itemName}
            onChange={(e) => handlePickItem(e.target.value)}
            placeholder={
              type === 'single_service'
                ? 'VD: Lấy nhân mụn lẻ, Gội đầu dưỡng sinh...'
                : 'Chọn từ danh mục hoặc nhập tên mỹ phẩm...'
            }
            className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border text-sm"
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
        </div>

        <div className="grid grid-cols-2 gap-3">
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
                { label: '350k', value: 350000 },
                { label: '500k', value: 500000 },
              ]}
              onSelect={setAmount}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Ngày thu
            </label>
            <input
              type="date"
              required
              value={paidAt}
              onChange={(e) => setPaidAt(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-spa-border text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {(['transfer', 'cash'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMethod(m)}
              className={`py-2 rounded-xl text-xs font-semibold border transition-colors ${
                method === m
                  ? 'bg-emerald-50 border-emerald-500 text-emerald-700'
                  : 'bg-white border-spa-border text-spa-muted'
              }`}
            >
              {m === 'transfer' ? 'Chuyển khoản' : 'Tiền mặt'}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Khách hàng (tùy chọn)
            </label>
            <select
              value={customerId}
              onChange={(e) => handlePickCustomer(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-spa-border text-xs bg-white"
            >
              <option value="">-- Khách lẻ --</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              KTV / Người bán
            </label>
            {activeTechs.length > 0 ? (
              <select
                value={technicianName}
                onChange={(e) => setTechnicianName(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-spa-border text-xs bg-white"
              >
                <option value="">-- Chọn KTV --</option>
                {activeTechs.map((t) => (
                  <option key={t.id} value={t.name}>
                    {t.name}
                  </option>
                ))}
              </select>
            ) : (
              <input
                value={technicianName}
                onChange={(e) => setTechnicianName(e.target.value)}
                placeholder="VD: KTV Lan"
                className="w-full px-3 py-2.5 rounded-xl border border-spa-border text-xs"
              />
            )}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-spa-plum mb-1">Ghi chú</label>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ghi chú thêm..."
            className="w-full px-3.5 py-2 rounded-xl border border-spa-border text-sm"
          />
        </div>
      </form>
    </Modal>
  );
}
