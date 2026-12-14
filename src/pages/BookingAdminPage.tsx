import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlarmClock,
  AlertTriangle,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  Edit3,
  HelpCircle,
  MessageCircle,
  Phone,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { FormErrorBanner } from '../components/ui/FormErrorBanner';
import { EmptyState } from '../components/ui/EmptyState';
import { CheckinModal } from '../components/customer/CheckinModal';
import { useApp } from '../store/AppContext';
import { useToast } from '../components/ui/Toast';
import { downloadIcsEvent } from '../services/icsService';
import {
  IPHONE_SHORTCUT_NAME,
  buildIphoneAlarmPayload,
  triggerIphoneAlarm,
} from '../services/alarmService';
import { openZaloWithReminder } from '../services/zaloService';
import {
  buildAppointmentAlarmTitle,
  formatDateVN,
  generateId,
  normalizePhone,
  normalizeVietnamese,
  subtractMinutesFromTime,
  todayISO,
} from '../utils/format';
import { getFriendlyErrorMessage } from '../utils/errors';
import type { CustomerPackage, SpaAppointment } from '../types/models';

export function BookingAdminPage() {
  const {
    appointments,
    customers,
    packages,
    services,
    settings,
    saveAppointment,
    deleteAppointment,
    checkinSession,
  } = useApp();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [showForm, setShowForm] = useState(false);
  const [justSavedAppt, setJustSavedAppt] = useState<SpaAppointment | null>(null);
  const [editing, setEditing] = useState<SpaAppointment | null>(null);
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [packageId, setPackageId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [serviceName, setServiceName] = useState('');
  const [technicianName, setTechnicianName] = useState('');
  const [date, setDate] = useState(todayISO());
  const [time, setTime] = useState('09:00');
  const [duration, setDuration] = useState(60);
  const [customTitle, setCustomTitle] = useState('');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [checkinPkg, setCheckinPkg] = useState<CustomerPackage | null>(null);
  const [showAlarmGuide, setShowAlarmGuide] = useState(false);

  const today = todayISO();
  const activeTechs = (settings.technicians || []).filter((t) => t.active);

  // UX2: Tự mở form tạo lịch đã điền sẵn khi đi từ Dashboard hoặc Hồ sơ khách hàng
  useEffect(() => {
    const isNew = searchParams.get('new');
    const preCustId = searchParams.get('customerId');
    const prePkgId = searchParams.get('packageId');
    if (!isNew && !preCustId) return;

    setEditing(null);
    setCustomerSearch('');
    setDate(todayISO());
    setTime('09:00');
    setDuration(60);
    setCustomTitle('');
    setNote('');
    setTechnicianName(activeTechs[0]?.name || '');

    if (preCustId) {
      const cust = customers.find((c) => c.id === preCustId);
      setCustomerId(preCustId);
      setCustomerName(cust?.fullName || '');
      setCustomerPhone(cust?.phone || '');
      const matchedPkg =
        (prePkgId && packages.find((p) => p.id === prePkgId)) ||
        packages.find(
          (p) =>
            p.customerId === preCustId &&
            p.status === 'active' &&
            p.totalSessions - p.usedSessions > 0
        );
      setPackageId(matchedPkg?.id || '');
      setServiceName(matchedPkg?.serviceName || services[0]?.name || '');
    } else {
      setCustomerId('');
      setPackageId('');
      setCustomerName('');
      setCustomerPhone('');
      setServiceName(services[0]?.name || '');
    }

    setShowForm(true);
    setSearchParams({}, { replace: true });
  }, [searchParams, customers, packages, services]);

  // LG1: Cảnh báo mềm nếu trùng khung giờ (±30 phút)
  const conflictingAppts = useMemo(() => {
    if (!date || !time) return [];
    const [hh, mm] = time.split(':').map(Number);
    const targetMins = (hh || 0) * 60 + (mm || 0);
    return appointments.filter((a) => {
      if (a.status !== 'planned' || a.date !== date || a.id === editing?.id) return false;
      const [ah, am] = a.time.split(':').map(Number);
      const mins = (ah || 0) * 60 + (am || 0);
      return Math.abs(mins - targetMins) < 30;
    });
  }, [appointments, date, time, editing?.id]);

  const filteredCustomers = useMemo(() => {
    const q = normalizeVietnamese(customerSearch);
    const digits = normalizePhone(customerSearch);
    if (!q && !digits) return customers.slice(0, 30);
    return customers
      .filter((c) => {
        const matchName = q && normalizeVietnamese(c.fullName).includes(q);
        const matchPhone = digits && normalizePhone(c.phone).includes(digits);
        return matchName || matchPhone;
      })
      .slice(0, 30);
  }, [customers, customerSearch]);

  const customerActivePackages = useMemo(() => {
    if (!customerId) return [];
    return packages.filter(
      (p) =>
        p.customerId === customerId &&
        p.status === 'active' &&
        p.totalSessions - p.usedSessions > 0
    );
  }, [packages, customerId]);

  const grouped = useMemo(() => {
    const planned = appointments.filter((a) => a.status === 'planned');
    const todayList = planned.filter((a) => a.date === today);
    const upcomingList = planned.filter((a) => a.date > today);
    const pastList = appointments
      .filter((a) => a.status !== 'planned' || a.date < today)
      .slice()
      .reverse()
      .slice(0, 20);
    return { todayList, upcomingList, pastList };
  }, [appointments, today]);

  const openCreateModal = () => {
    setEditing(null);
    setCustomerSearch('');
    setCustomerId('');
    setPackageId('');
    setCustomerName('');
    setCustomerPhone('');
    setServiceName(services[0]?.name || '');
    setTechnicianName(activeTechs[0]?.name || '');
    setDate(todayISO());
    setTime('09:00');
    setDuration(60);
    setCustomTitle('');
    setNote('');
    setFormError('');
    setShowForm(true);
  };

  const openEditModal = (a: SpaAppointment) => {
    setEditing(a);
    setCustomerSearch('');
    setCustomerId(a.customerId || '');
    setPackageId(a.packageId || '');
    setCustomerName(a.customerName || '');
    setCustomerPhone(a.customerPhone || '');
    setServiceName(a.serviceName || '');
    setTechnicianName(a.technicianName || '');
    setDate(a.date);
    setTime(a.time);
    setDuration(a.durationMinutes || 60);
    setCustomTitle(a.title);
    setNote(a.note || '');
    setFormError('');
    setShowForm(true);
  };

  const handlePickCustomer = (id: string) => {
    setCustomerId(id);
    setPackageId('');
    const found = customers.find((c) => c.id === id);
    if (found) {
      setCustomerName(found.fullName);
      setCustomerPhone(found.phone);
      const firstPkg = packages.find(
        (p) =>
          p.customerId === id &&
          p.status === 'active' &&
          p.totalSessions - p.usedSessions > 0
      );
      if (firstPkg) {
        setPackageId(firstPkg.id);
        setServiceName(firstPkg.serviceName);
      }
    }
  };

  const handlePickPackage = (id: string) => {
    setPackageId(id);
    const pkg = customerActivePackages.find((p) => p.id === id);
    if (pkg) setServiceName(pkg.serviceName);
  };

  const autoTitlePreview = buildAppointmentAlarmTitle({
    serviceName,
    customerName,
    time,
    fallbackTitle: customTitle,
  });

  const handleSave = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    setFormError('');

    if (!customerName.trim() && !serviceName.trim() && !customTitle.trim()) {
      const msg = 'Vui lòng nhập ít nhất Tên khách hàng, Dịch vụ hoặc Tiêu đề lịch hẹn.';
      setFormError(msg);
      showToast(msg, 'error');
      return;
    }

    const cleanPhone = normalizePhone(customerPhone);
    if (customerPhone.trim() && cleanPhone.length < 9) {
      const msg = 'Số điện thoại chưa hợp lệ (cần ít nhất 9 chữ số).';
      setFormError(msg);
      showToast(msg, 'error');
      return;
    }

    if (!date) {
      const msg = 'Vui lòng chọn ngày hẹn.';
      setFormError(msg);
      showToast(msg, 'error');
      return;
    }

    if (!time) {
      const msg = 'Vui lòng chọn giờ khách đến.';
      setFormError(msg);
      showToast(msg, 'error');
      return;
    }

    const finalTitle = customTitle.trim() || autoTitlePreview;
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const appt: SpaAppointment = {
        id: editing?.id || generateId('appt'),
        title: finalTitle,
        date,
        time,
        durationMinutes: duration,
        customerId: customerId || undefined,
        packageId: packageId || undefined,
        customerName: customerName.trim() || undefined,
        customerPhone: customerPhone.trim() || undefined,
        serviceName: serviceName.trim() || undefined,
        technicianName: technicianName.trim() || undefined,
        note: note.trim() || undefined,
        status: editing?.status || 'planned',
        createdAt: editing?.createdAt || now,
        updatedAt: now,
      };
      await saveAppointment(appt);
      showToast(editing ? 'Đã cập nhật lịch hẹn thành công' : 'Đã tạo lịch hẹn thành công');
      setShowForm(false);
      if (!editing) {
        setJustSavedAppt(appt);
      }
    } catch (err) {
      const msg = getFriendlyErrorMessage(err);
      setFormError(msg);
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleExportCalendar = (a: SpaAppointment) => {
    const alarmTitle = buildAppointmentAlarmTitle({
      serviceName: a.serviceName,
      customerName: a.customerName,
      time: a.time,
      fallbackTitle: a.title,
    });
    downloadIcsEvent({
      uid: a.id,
      title: alarmTitle,
      description: [
        a.customerName && `Khách: ${a.customerName}`,
        a.customerPhone && `SĐT: ${a.customerPhone}`,
        a.serviceName && `Dịch vụ: ${a.serviceName}`,
        a.technicianName && `KTV: ${a.technicianName}`,
        a.note,
      ]
        .filter(Boolean)
        .join('\n'),
      location: settings.spaAddress,
      date: a.date,
      timeSlot: a.time,
      durationMinutes: a.durationMinutes,
    });
    showToast(`Đã tạo lịch iPhone (nhắc trước 15'): ${alarmTitle}`);
  };

  const handleSetIphoneAlarm = async (a: SpaAppointment) => {
    const payload = buildIphoneAlarmPayload({
      date: a.date,
      time: a.time,
      serviceName: a.serviceName,
      customerName: a.customerName,
      fallbackTitle: a.title,
      leadMinutes: 15,
    });
    await triggerIphoneAlarm(payload);
    showToast(`Đang mở Báo thức iPhone lúc ${payload.alarmTime} (-15')`);
  };

  const handleComplete = async (a: SpaAppointment) => {
    try {
      await saveAppointment({
        ...a,
        status: 'completed',
        updatedAt: new Date().toISOString(),
      });
      showToast('Đã đánh dấu hoàn thành lịch hẹn');

      const matchedPkg = packages.find(
        (p) =>
          p.status === 'active' &&
          p.totalSessions - p.usedSessions > 0 &&
          (p.id === a.packageId ||
            (a.customerId && p.customerId === a.customerId) ||
            (a.customerPhone &&
              customers.some(
                (c) =>
                  c.id === p.customerId &&
                  normalizePhone(c.phone) === normalizePhone(a.customerPhone!)
              )))
      );
      if (matchedPkg) {
        setCheckinPkg(matchedPkg);
      }
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleDelete = async (a: SpaAppointment) => {
    if (!window.confirm(`Xóa lịch hẹn "${a.title}" ngày ${formatDateVN(a.date)}?`)) {
      return;
    }
    try {
      await deleteAppointment(a.id);
      showToast('Đã xóa lịch hẹn', 'info');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    }
  };

  const handleZalo = async (a: SpaAppointment) => {
    if (!a.customerPhone) return;
    const copied = await openZaloWithReminder({
      spaName: settings.spaName,
      customerName: a.customerName || 'quý khách',
      phone: a.customerPhone,
      serviceName: a.serviceName || a.title,
      dueDate: a.date,
      timeSlot: a.time,
    });
    if (copied) showToast('Đã copy tin nhắn xác nhận & mở Zalo');
  };

  const renderAppointmentCard = (a: SpaAppointment, isPast = false) => {
    const alarmTime = subtractMinutesFromTime(a.time, 15);
    const displayTitle = buildAppointmentAlarmTitle({
      serviceName: a.serviceName,
      customerName: a.customerName,
      time: a.time,
      fallbackTitle: a.title,
    });

    return (
      <Card key={a.id} className={`space-y-2.5 ${isPast ? 'opacity-75' : ''}`}>
        <div className="flex items-start justify-between gap-2">
          <div
            onClick={() => a.customerId && navigate(`/customers/${a.customerId}`)}
            className={`min-w-0 ${a.customerId ? 'cursor-pointer' : ''}`}
          >
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="px-2 py-0.5 rounded-lg bg-spa-rose-soft text-spa-rose-deep text-xs font-bold">
                {a.time}
              </span>
              <span className="text-xs font-semibold text-spa-muted">
                {formatDateVN(a.date)}
              </span>
              {a.status === 'completed' && <Badge variant="success">Hoàn thành</Badge>}
            </div>
            <p className="font-bold text-sm text-spa-plum mt-1">{displayTitle}</p>
            {(a.customerName || a.technicianName) && (
              <p className="text-xs text-spa-muted mt-0.5">
                {a.customerName}
                {a.customerPhone ? ` · ${a.customerPhone}` : ''}
                {a.technicianName ? ` · KTV: ${a.technicianName}` : ''}
              </p>
            )}
            {a.note && <p className="text-xs text-spa-muted italic mt-0.5">{a.note}</p>}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => openEditModal(a)}
              className="p-1.5 rounded-lg bg-spa-cream border border-spa-border text-spa-plum"
              aria-label="Sửa lịch"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleDelete(a)}
              className="p-1.5 rounded-lg bg-red-50 border border-red-200 text-red-600"
              aria-label="Xóa lịch"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* iPhone Alarm & Calendar Reminder Row */}
        {a.status === 'planned' && (
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => handleSetIphoneAlarm(a)}
              className="py-2 px-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold flex items-center justify-center gap-1"
            >
              <AlarmClock className="w-3.5 h-3.5 shrink-0" />
              <span>Báo thức {alarmTime} (-15′)</span>
            </button>
            <button
              type="button"
              onClick={() => handleExportCalendar(a)}
              className="py-2 px-2 rounded-xl bg-spa-rose-soft border border-spa-border text-spa-rose-deep text-[11px] font-semibold flex items-center justify-center gap-1"
            >
              <CalendarPlus className="w-3.5 h-3.5 shrink-0" />
              <span>Lịch iPhone (-15′)</span>
            </button>
          </div>
        )}

        {/* Quick Contact + Complete */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-spa-border/70">
          <div className="flex items-center gap-1.5">
            {a.customerPhone && (
              <>
                <a
                  href={`tel:${a.customerPhone}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Gọi</span>
                </a>
                <button
                  type="button"
                  onClick={() => handleZalo(a)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-50 text-sky-700 border border-sky-200 text-xs font-semibold"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Zalo</span>
                </button>
              </>
            )}
          </div>
          {a.status === 'planned' ? (
            <button
              type="button"
              onClick={() => handleComplete(a)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-spa-rose text-white text-xs font-semibold"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Hoàn thành</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={async () => {
                await saveAppointment({
                  ...a,
                  status: 'planned',
                  updatedAt: new Date().toISOString(),
                });
                showToast('Đã mở lại lịch hẹn');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-spa-cream border border-spa-border text-spa-plum text-xs font-semibold"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Mở lại</span>
            </button>
          )}
        </div>
      </Card>
    );
  };

  return (
    <MobileShell
      title="Lịch hẹn & Nhắc việc"
      subtitle="Báo thức & Lịch iPhone nhắc trước 15 phút"
      rightAction={
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-gradient-to-r from-spa-rose to-spa-rose-deep text-white text-xs font-semibold shadow-soft"
        >
          <Plus className="w-4 h-4" />
          <span>Tạo lịch</span>
        </button>
      }
    >
      {/* iPhone Alarm Shortcut Setup Tip */}
      <Card
        onClick={() => setShowAlarmGuide(true)}
        className="flex items-center justify-between gap-2 bg-amber-50/70 border-amber-200"
      >
        <div className="flex items-center gap-2 min-w-0">
          <AlarmClock className="w-5 h-5 text-amber-700 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-bold text-amber-900">
              Đặt Báo thức iPhone tự động (không cần mở app)
            </p>
            <p className="text-[11px] text-amber-800/85 truncate">
              Bấm xem hướng dẫn cài Phím tắt "{IPHONE_SHORTCUT_NAME}" 1 lần duy nhất
            </p>
          </div>
        </div>
        <HelpCircle className="w-4 h-4 text-amber-700 shrink-0" />
      </Card>

      {/* Today's Appointments */}
      {grouped.todayList.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-bold uppercase tracking-wider text-spa-rose-deep">
              Hôm nay ({grouped.todayList.length})
            </h2>
            <Badge variant="rose">{formatDateVN(today)}</Badge>
          </div>
          {grouped.todayList.map((a) => renderAppointmentCard(a))}
        </div>
      )}

      {/* Upcoming Appointments */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs font-bold uppercase tracking-wider text-spa-muted">
            Sắp tới ({grouped.upcomingList.length})
          </h2>
        </div>

        {grouped.todayList.length === 0 && grouped.upcomingList.length === 0 ? (
          <EmptyState
            icon={<CalendarClock className="w-6 h-6" />}
            title="Chưa có lịch hẹn sắp tới"
            description="Tạo lịch hẹn gắn với khách hàng và bấm đặt Báo thức / Lịch iPhone để nhắc trước 15 phút."
            action={
              <button
                type="button"
                onClick={openCreateModal}
                className="px-4 py-2 rounded-xl bg-spa-rose text-white text-xs font-semibold"
              >
                + Tạo lịch hẹn
              </button>
            }
          />
        ) : (
          grouped.upcomingList.map((a) => renderAppointmentCard(a))
        )}
      </div>

      {/* Past / Completed */}
      {grouped.pastList.length > 0 && (
        <div className="space-y-2.5">
          <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-spa-muted">
            Đã qua / Hoàn thành ({grouped.pastList.length})
          </h2>
          {grouped.pastList.map((a) => renderAppointmentCard(a, true))}
        </div>
      )}

      {/* Create / Edit Appointment Modal */}
      <Modal
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editing ? 'Chỉnh sửa lịch hẹn' : 'Tạo lịch hẹn mới'}
        footer={
          <div className="space-y-2">
            <FormErrorBanner message={formError} />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="flex-1 py-2.5 rounded-xl border border-spa-border text-sm font-medium text-spa-muted"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => handleSave()}
                disabled={saving}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-spa-rose to-spa-rose-deep text-white text-sm font-semibold shadow-soft disabled:opacity-60"
              >
                {saving ? 'Đang lưu...' : editing ? 'Lưu thay đổi' : 'Lưu lịch hẹn'}
              </button>
            </div>
          </div>
        }
      >
        <form id="appointment-form" noValidate onSubmit={handleSave} className="space-y-3">
          {customers.length > 0 && (
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-spa-plum">
                Chọn khách hàng có sẵn
              </label>
              <input
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                placeholder="Tìm tên (không dấu) hoặc SĐT..."
                className="w-full px-3 py-2 rounded-xl border border-spa-border text-xs"
              />
              <select
                value={customerId}
                onChange={(e) => handlePickCustomer(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-spa-border bg-white text-xs"
              >
                <option value="">-- Khách mới / Nhập tay --</option>
                {filteredCustomers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} · {c.phone}
                  </option>
                ))}
              </select>
            </div>
          )}

          {customerActivePackages.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-spa-plum mb-1">
                Gắn gói liệu trình đang chạy
              </label>
              <select
                value={packageId}
                onChange={(e) => handlePickPackage(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-spa-border bg-white text-xs"
              >
                <option value="">-- Dịch vụ lẻ / Không gắn gói --</option>
                {customerActivePackages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.serviceName} (Còn {p.totalSessions - p.usedSessions}/{p.totalSessions} buổi)
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-spa-plum mb-1">
                Tên khách
              </label>
              <input
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="VD: Minh Anh"
                className="w-full px-3 py-2 rounded-xl border border-spa-border text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-spa-plum mb-1">
                Số điện thoại
              </label>
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="090xxxxxxx"
                className="w-full px-3 py-2 rounded-xl border border-spa-border text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-spa-plum mb-1">
                Dịch vụ
              </label>
              <input
                list="amies-appt-services"
                value={serviceName}
                onChange={(e) => setServiceName(e.target.value)}
                placeholder="VD: Làm móng, Triệt lông..."
                className="w-full px-3 py-2 rounded-xl border border-spa-border text-xs"
              />
              <datalist id="amies-appt-services">
                {services.map((s) => (
                  <option key={s.id} value={s.name} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-xs font-semibold text-spa-plum mb-1">
                KTV phụ trách
              </label>
              {activeTechs.length > 0 ? (
                <select
                  value={technicianName}
                  onChange={(e) => setTechnicianName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-spa-border bg-white text-xs"
                >
                  <option value="">-- Chưa phân --</option>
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
                  className="w-full px-3 py-2 rounded-xl border border-spa-border text-xs"
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-spa-muted mb-1">
                Ngày hẹn
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-2 py-2 rounded-xl border border-spa-border text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-spa-muted mb-1">
                Giờ khách đến
              </label>
              <input
                type="time"
                required
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full px-2 py-2 rounded-xl border border-spa-border text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-spa-muted mb-1">
                Thời lượng
              </label>
              <select
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className="w-full px-2 py-2 rounded-xl border border-spa-border bg-white text-xs"
              >
                <option value={30}>30 phút</option>
                <option value={60}>60 phút</option>
                <option value={90}>90 phút</option>
                <option value={120}>120 phút</option>
              </select>
            </div>
          </div>

          {/* LG1: Soft Conflict Warning */}
          {conflictingAppts.length > 0 && (
            <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-700">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <div>
                <p className="font-bold">Lưu ý trùng khung giờ ({date ? formatDateVN(date) : ''}):</p>
                <p>
                  Đã có {conflictingAppts.length} lịch gần giờ này:{' '}
                  {conflictingAppts
                    .map((c) => `${c.time} (${c.customerName || c.title})`)
                    .join(', ')}
                </p>
              </div>
            </div>
          )}

          {/* Live Alarm Title Preview */}
          <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 space-y-1">
            <p className="text-[11px] font-semibold text-amber-800">
              Nhãn báo thức (-15′ lúc {subtractMinutesFromTime(time, 15)}):
            </p>
            <p className="text-xs font-bold text-spa-plum">{autoTitlePreview}</p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Tiêu đề tùy chỉnh (để trống sẽ tự dùng nhãn trên)
            </label>
            <input
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder={autoTitlePreview}
              className="w-full px-3 py-2 rounded-xl border border-spa-border text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1">
              Ghi chú
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ghi chú yêu cầu riêng..."
              className="w-full px-3 py-2 rounded-xl border border-spa-border text-xs"
            />
          </div>
        </form>
      </Modal>

      {/* UX3: Post-save Quick Alarm & Calendar Prompt */}
      <Modal
        open={Boolean(justSavedAppt)}
        onClose={() => setJustSavedAppt(null)}
        title="Đã lưu lịch hẹn!"
      >
        {justSavedAppt && (
          <div className="space-y-3">
            <div className="p-3.5 rounded-2xl bg-spa-cream border border-spa-border space-y-1">
              <p className="text-sm font-bold text-spa-plum">
                {buildAppointmentAlarmTitle({
                  serviceName: justSavedAppt.serviceName,
                  customerName: justSavedAppt.customerName,
                  time: justSavedAppt.time,
                  fallbackTitle: justSavedAppt.title,
                })}
              </p>
              <p className="text-xs text-spa-muted">
                Ngày {formatDateVN(justSavedAppt.date)} • Báo trước 15′ lúc{' '}
                <strong className="text-amber-700">
                  {subtractMinutesFromTime(justSavedAppt.time, 15)}
                </strong>
              </p>
            </div>
            <p className="text-xs text-spa-muted">
              Đặt ngay vào Báo thức hoặc Lịch iPhone để nhận nhắc nhở kể cả khi đóng app:
            </p>
            <div className="space-y-2">
              <button
                type="button"
                onClick={async () => {
                  await handleSetIphoneAlarm(justSavedAppt);
                  setJustSavedAppt(null);
                }}
                className="w-full py-3 rounded-xl bg-amber-500 text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-soft"
              >
                <AlarmClock className="w-4 h-4" />
                <span>
                  Đặt Báo thức iPhone lúc {subtractMinutesFromTime(justSavedAppt.time, 15)} (-15′)
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  handleExportCalendar(justSavedAppt);
                  setJustSavedAppt(null);
                }}
                className="w-full py-2.5 rounded-xl bg-spa-rose-soft border border-spa-border text-spa-rose-deep text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <CalendarPlus className="w-4 h-4" />
                <span>Thêm vào Lịch iPhone (.ics -15′)</span>
              </button>
              <button
                type="button"
                onClick={() => setJustSavedAppt(null)}
                className="w-full py-2 rounded-xl text-xs font-medium text-spa-muted"
              >
                Để sau
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* iPhone Alarm Shortcut Guide Modal */}
      <Modal
        open={showAlarmGuide}
        onClose={() => setShowAlarmGuide(false)}
        title={`Cài Phím tắt Báo thức iPhone (${IPHONE_SHORTCUT_NAME})`}
      >
        <div className="space-y-3 text-xs text-spa-plum leading-relaxed">
          <p className="text-spa-muted">
            Vì iOS không cho web tự đặt Báo thức trực tiếp, bạn chỉ cần tạo{' '}
            <strong>1 Phím tắt (Shortcuts)</strong> trong 60 giây. Sau đó mỗi lần bấm nút{' '}
            <strong>"Báo thức (-15′)"</strong> trên app, iPhone sẽ tự động tạo báo thức kêu to kể cả khi tắt app:
          </p>
          <ol className="list-decimal pl-4 space-y-2">
            <li>
              Mở ứng dụng <strong>Phím tắt (Shortcuts)</strong> có sẵn trên iPhone → bấm dấu{' '}
              <strong>+</strong> → đặt tên chính xác là{' '}
              <code className="px-1.5 py-0.5 rounded bg-spa-rose-soft text-spa-rose-deep font-bold">
                {IPHONE_SHORTCUT_NAME}
              </code>
            </li>
            <li>
              Thêm tác vụ <strong>Tách văn bản (Split Text)</strong>: chọn{' '}
              <em>Đầu vào Phím tắt (Shortcut Input)</em>, tách theo <strong>Tùy chỉnh</strong> nhập dấu{' '}
              <code className="px-1 py-0.5 rounded bg-spa-cream border">|</code>
            </li>
            <li>
              Thêm 2 tác vụ <strong>Lấy mục từ danh sách (Get Item from List)</strong>:
              <br />• Mục đầu tiên (First Item) = <em>Giờ báo thức (đã trừ 15′)</em>
              <br />• Mục cuối cùng (Last Item) = <em>Tiêu đề (VD: Làm móng cho chị Lan lúc 09:00)</em>
            </li>
            <li>
              Thêm tác vụ <strong>Tạo báo thức (Create Alarm)</strong>:
              <br />• Giờ = <em>Mục đầu tiên</em>
              <br />• Nhãn = <em>Mục cuối cùng</em>
            </li>
          </ol>
          <p className="p-2.5 rounded-xl bg-spa-cream border border-spa-border text-[11px] text-spa-muted">
            Mẹo: Nếu chưa muốn cài Phím tắt, bạn vẫn có thể bấm nút{' '}
            <strong>"Lịch iPhone (-15′)"</strong> để thêm thẳng vào Apple Calendar — vẫn báo thông báo trước 15 phút ngay cả khi đóng app!
          </p>
        </div>
      </Modal>

      <CheckinModal
        open={Boolean(checkinPkg)}
        onClose={() => setCheckinPkg(null)}
        pkg={checkinPkg}
        technicians={settings.technicians}
        onConfirm={async (input) => {
          await checkinSession(input);
          showToast('Đã check-in trừ 1 buổi từ lịch hẹn');
        }}
      />
    </MobileShell>
  );
}
