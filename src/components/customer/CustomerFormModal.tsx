import { useEffect, useState, type FormEvent } from 'react';
import { Modal } from '../ui/Modal';
import type { Customer } from '../../types/models';
import { SKIN_CONDITION_PRESETS, generateId } from '../../utils/format';

interface CustomerFormModalProps {
  open: boolean;
  onClose: () => void;
  initial?: Customer;
  onSave: (customer: Customer) => Promise<void>;
}

export function CustomerFormModal({
  open,
  onClose,
  initial,
  onSave,
}: CustomerFormModalProps) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [birthday, setBirthday] = useState('');
  const [allergies, setAllergies] = useState('');
  const [skinConditions, setSkinConditions] = useState<string[]>([]);
  const [customTag, setCustomTag] = useState('');
  const [pathologyNotes, setPathologyNotes] = useState('');
  const [treatmentProtocol, setTreatmentProtocol] = useState('');
  const [homecareNotes, setHomecareNotes] = useState('');
  const [deviceSettings, setDeviceSettings] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFullName(initial?.fullName || '');
    setPhone(initial?.phone || '');
    setBirthday(initial?.birthday || '');
    setAllergies(initial?.allergies || '');
    setSkinConditions(initial?.skinConditions || []);
    setPathologyNotes(initial?.pathologyNotes || '');
    setTreatmentProtocol(initial?.treatmentProtocol || '');
    setHomecareNotes(initial?.homecareNotes || '');
    setDeviceSettings(initial?.deviceSettings || '');
    setCustomTag('');
  }, [open, initial]);

  const toggleTag = (tag: string) => {
    setSkinConditions((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const addCustomTag = () => {
    const t = customTag.trim();
    if (!t) return;
    if (!skinConditions.includes(t)) {
      setSkinConditions((prev) => [...prev, t]);
    }
    setCustomTag('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !phone.trim()) return;
    setSaving(true);
    try {
      const now = new Date().toISOString();
      await onSave({
        id: initial?.id || generateId('cust'),
        fullName: fullName.trim(),
        phone: phone.trim(),
        birthday: birthday || undefined,
        allergies: allergies.trim() || undefined,
        skinConditions,
        pathologyNotes: pathologyNotes.trim(),
        treatmentProtocol: treatmentProtocol.trim(),
        homecareNotes: homecareNotes.trim() || undefined,
        deviceSettings: deviceSettings.trim() || undefined,
        createdAt: initial?.createdAt || now,
        updatedAt: now,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? 'Cập nhật hồ sơ khách hàng' : 'Thêm khách hàng mới'}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Họ và tên <span className="text-red-500">*</span>
            </label>
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="VD: Nguyễn Minh Anh"
              className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Số điện thoại <span className="text-red-500">*</span>
            </label>
            <input
              required
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="090xxxxxxx"
              className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Ngày sinh
            </label>
            <input
              type="date"
              value={birthday}
              onChange={(e) => setBirthday(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-spa-border text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-red-700 mb-1">
              Lưu ý dị ứng / Chống chỉ định
            </label>
            <input
              value={allergies}
              onChange={(e) => setAllergies(e.target.value)}
              placeholder="VD: Dị ứng BHA, hương liệu..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-red-200 bg-red-50/40 text-sm focus:outline-none focus:ring-2 focus:ring-red-300"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-spa-plum mb-1.5">
            Bệnh lý / Tình trạng da
          </label>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {SKIN_CONDITION_PRESETS.map((tag) => {
              const active = skinConditions.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleTag(tag)}
                  className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                    active
                      ? 'bg-spa-rose text-white border-spa-rose-deep'
                      : 'bg-spa-cream text-spa-muted border-spa-border hover:border-spa-rose/50'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
          <div className="flex gap-2">
            <input
              value={customTag}
              onChange={(e) => setCustomTag(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addCustomTag();
                }
              }}
              placeholder="Thêm tag khác..."
              className="flex-1 px-3 py-2 rounded-xl border border-spa-border text-xs focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
            />
            <button
              type="button"
              onClick={addCustomTag}
              className="px-3 py-2 rounded-xl bg-spa-rose-soft text-spa-rose-deep text-xs font-semibold"
            >
              Thêm
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-spa-plum mb-1">
            Mô tả bệnh lý chi tiết
          </label>
          <textarea
            rows={2}
            value={pathologyNotes}
            onChange={(e) => setPathologyNotes(e.target.value)}
            placeholder="Tình trạng da, vùng mụn/nám, độ nhạy cảm..."
            className="w-full px-3.5 py-2 rounded-xl border border-spa-border text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-spa-plum mb-1">
            Phương pháp & Phác đồ điều trị
          </label>
          <textarea
            rows={2}
            value={treatmentProtocol}
            onChange={(e) => setTreatmentProtocol(e.target.value)}
            placeholder="Phác đồ buổi điều trị, liệu trình đề xuất..."
            className="w-full px-3.5 py-2 rounded-xl border border-spa-border text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-spa-plum mb-1">
            Sản phẩm chăm sóc tại nhà
          </label>
          <input
            value={homecareNotes}
            onChange={(e) => setHomecareNotes(e.target.value)}
            placeholder="VD: SRM Cetaphil, Serum B5, KCN..."
            className="w-full px-3.5 py-2 rounded-xl border border-spa-border text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-spa-plum mb-1">
            Thông số máy / Mức năng lượng
          </label>
          <input
            value={deviceSettings}
            onChange={(e) => setDeviceSettings(e.target.value)}
            placeholder="VD: Diode Laser 14J, RF 40°C..."
            className="w-full px-3.5 py-2 rounded-xl border border-spa-border text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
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
            {saving ? 'Đang lưu...' : 'Lưu hồ sơ'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
