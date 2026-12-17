import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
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
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Modal, ModalActions } from '../components/ui/Modal';
import { FormErrorBanner } from '../components/ui/FormErrorBanner';
import { EmptyState } from '../components/ui/EmptyState';
import {
  Button,
  Field,
  FieldRow,
  IconButton,
  Input,
  Segmented,
  Select,
  Textarea,
} from '../components/ui/form';
import { DatePickerField, TimePickerField } from '../components/ui/DateTimePicker';
import { CheckinModal } from '../components/customer/CheckinModal';
import { useApp } from '../store/AppContext';
import { useToast } from '../components/ui/Toast';
import { downloadIcsEvent } from '../services/icsService';
import {
  IPHONE_SHORTCUT_NAME,
  buildIphoneAlarmPayload,
  triggerIphoneAlarm,
  type IphoneAlarmPayload,
} from '../services/alarmService';
import { openZaloWithReminder } from '../services/zaloService';
import {
  buildAppointmentAlarmTitle,
  formatDateVN,
  generateId,
  getAlarmInfo,
  isValidVNPhone,
  normalizePhone,
  normalizeVietnamese,
} from '../utils/format';
import { getFriendlyErrorMessage } from '../utils/errors';
import type { CustomerPackage, SpaAppointment } from '../types/models';

const STANDARD_DURATIONS = [30, 60, 90, 120];

function timeToMinutes(t: string): number {
  const [h, m] = (t || '00:00').split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

function sortByDateTime(a: SpaAppointment, b: SpaAppointment): number {
  return `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`);
}

function isUsablePackage(p: CustomerPackage): boolean {
  return p.kind !== 'debt' && p.status === 'active' && p.totalSessions - p.usedSessions > 0;
}

function nowMinutes(): number {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}

export function BookingAdminPage() {
  const {
    appointments,
    customers,
    packages,
    services,
    settings,
    today,
    saveAppointment,
    deleteAppointment,
    checkinSession,
  } = useApp();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const fieldId = useId();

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
  const [date, setDate] = useState(today);
  const [time, setTime] = useState('09:00');
  const [duration, setDuration] = useState(60);
  const [customTitle, setCustomTitle] = useState('');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  const [checkinCtx, setCheckinCtx] = useState<{
    pkg: CustomerPackage;
    appt: SpaAppointment;
  } | null>(null);
  const [showAlarmGuide, setShowAlarmGuide] = useState(false);

  // Đồng hồ phút để nhận biết lịch "Quá giờ" và cập nhật trạng thái nút Báo thức
  const [clockMinutes, setClockMinutes] = useState(nowMinutes);
  useEffect(() => {
    const timer = window.setInterval(() => setClockMinutes(nowMinutes()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    setClockMinutes(nowMinutes());
  }, [today]);

  const activeTechs = (settings.technicians || []).filter((t) => t.active);

  // UX2: Tự mở form tạo lịch đã điền sẵn khi đi từ Dashboard hoặc Hồ sơ khách hàng
  useEffect(() => {
    const isNew = searchParams.get('new');
    const preCustId = searchParams.get('customerId');
    const prePkgId = searchParams.get('packageId');
    if (!isNew && !preCustId) return;

    setEditing(null);
    setCustomerSearch('');
    setDate(today);
    setTime('09:00');
    setDuration(60);
    setCustomTitle('');
    setNote('');
    setFormError('');
    setTechnicianName(activeTechs[0]?.name || '');

    if (preCustId) {
      const cust = customers.find((c) => c.id === preCustId);
      setCustomerId(preCustId);
      setCustomerName(cust?.fullName || '');
      setCustomerPhone(cust?.phone || '');
      const matchedPkg =
        (prePkgId && packages.find((p) => p.id === prePkgId)) ||
        packages.find((p) => p.customerId === preCustId && isUsablePackage(p));
      setPackageId(matchedPkg ? matchedPkg.id : '');
      setServiceName(matchedPkg ? matchedPkg.serviceName : services[0]?.name || '');
    } else {
      setCustomerId('');
      setPackageId('');
      setCustomerName('');
      setCustomerPhone('');
      setServiceName(services[0]?.name || '');
    }

    setShowForm(true);
    setSearchParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, customers, packages, services]);

  /** L16: lịch còn "planned" nhưng đã qua giờ kết thúc */
  const isOverdue = (a: SpaAppointment): boolean => {
    if (a.status !== 'planned') return false;
    if (a.date < today) return true;
    if (a.date > today) return false;
    return clockMinutes > timeToMinutes(a.time) + (a.durationMinutes || 60);
  };

  // L17: cảnh báo trùng giờ theo khoảng thời gian (có thời lượng)
  const conflictingAppts = useMemo(() => {
    if (!date || !time) return [];
    const start = timeToMinutes(time);
    const end = start + (duration || 60);
    const myTech = technicianName.trim();
    return appointments.filter((a) => {
      if (a.status !== 'planned' || a.date !== date || a.id === editing?.id) return false;
      const s = timeToMinutes(a.time);
      const e = s + (a.durationMinutes || 60);
      if (!(start < e && s < end)) return false;
      const otherTech = (a.technicianName || '').trim();
      if (myTech && otherTech) return myTech === otherTech;
      return true;
    });
  }, [appointments, date, time, duration, technicianName, editing?.id]);

  const busyTimes = useMemo(
    () =>
      appointments
        .filter((a) => a.status === 'planned' && a.date === date && a.id !== editing?.id)
        .map((a) => a.time),
    [appointments, date, editing?.id]
  );

  // L18: luôn có khách đang chọn trong danh sách; tìm không dấu + SĐT chuẩn hóa
  const customerOptions = useMemo(() => {
    const q = normalizeVietnamese(customerSearch);
    const digits = normalizePhone(customerSearch);
    let list = customers;
    if (q || digits) {
      list = customers.filter((c) => {
        const matchName = q && normalizeVietnamese(c.fullName).includes(q);
        const matchPhone = digits.length >= 3 && normalizePhone(c.phone).includes(digits);
        return matchName || matchPhone;
      });
    }
    list = list.slice(0, 30);
    if (customerId && !list.some((c) => c.id === customerId)) {
      const selected = customers.find((c) => c.id === customerId);
      if (selected) list = [selected, ...list];
    }
    return list;
  }, [customers, customerSearch, customerId]);

  const customerActivePackages = useMemo(() => {
    if (!customerId) return [];
    return packages.filter(
      (p) => p.customerId === customerId && (isUsablePackage(p) || p.id === packageId)
    );
  }, [packages, customerId, packageId]);

  const grouped = useMemo(() => {
    const planned = appointments.filter((a) => a.status === 'planned');
    const overdueList = planned.filter(isOverdue).sort(sortByDateTime);
    const activePlanned = planned.filter((a) => !isOverdue(a));
    const todayList = activePlanned.filter((a) => a.date === today).sort(sortByDateTime);
    const upcomingList = activePlanned.filter((a) => a.date > today).sort(sortByDateTime);
    const pastList = appointments
      .filter((a) => a.status !== 'planned')
      .slice()
      .sort((a, b) => sortByDateTime(b, a))
      .slice(0, 20);
    return { overdueList, todayList, upcomingList, pastList };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appointments, today, clockMinutes]);

  const resetForm = () => {
    setEditing(null);
    setCustomerSearch('');
    setCustomerId('');
    setPackageId('');
    setCustomerName('');
    setCustomerPhone('');
    setServiceName(services[0]?.name || '');
    setTechnicianName(activeTechs[0]?.name || '');
    setDate(today);
    setTime('09:00');
    setDuration(60);
    setCustomTitle('');
    setNote('');
    setFormError('');
  };

  const openCreateModal = () => {
    resetForm();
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
    // B14: tiêu đề tự sinh → để trống để tự cập nhật theo giờ/dịch vụ mới
    const storedAuto = buildAppointmentAlarmTitle({
      serviceName: a.serviceName,
      customerName: a.customerName,
      time: a.time,
    });
    setCustomTitle(a.title && a.title.trim() !== storedAuto ? a.title : '');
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
      const firstPkg = packages.find((p) => p.customerId === id && isUsablePackage(p));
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

  const autoTitle = buildAppointmentAlarmTitle({ serviceName, customerName, time });
  const formAlarmInfo = getAlarmInfo(date, time, 15);

  const handleSave = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (saving) return;
    setFormError('');

    const fail = (msg: string) => {
      setFormError(msg);
      showToast(msg, 'error');
    };

    if (!customerName.trim() && !serviceName.trim() && !customTitle.trim()) {
      return fail('Vui lòng nhập ít nhất Tên khách hàng, Dịch vụ hoặc Tiêu đề lịch hẹn.');
    }
    if (customerPhone.trim() && !isValidVNPhone(customerPhone)) {
      return fail('Số điện thoại chưa hợp lệ (10 số, bắt đầu bằng 0).');
    }
    if (!date) return fail('Vui lòng chọn ngày hẹn.');
    if (!time) return fail('Vui lòng chọn giờ khách đến.');

    // B14: luôn dựng lại tiêu đề tự động trừ khi người dùng gõ tiêu đề riêng
    const finalTitle =
      customTitle.trim() ||
      buildAppointmentAlarmTitle({ serviceName, customerName, time });
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const appt: SpaAppointment = {
        id: editing?.id || generateId('appt'),
        title: finalTitle,
        date,
        time,
        durationMinutes: duration || 60,
        customerId: customerId || undefined,
        packageId: packageId || undefined,
        customerName: customerName.trim() || undefined,
        customerPhone: customerPhone.trim() || undefined,
        serviceName: serviceName.trim() || undefined,
        technicianName: technicianName.trim() || undefined,
        note: note.trim() || undefined,
        status: editing?.status || 'planned',
        checkinLogId: editing?.checkinLogId,
        createdAt: editing?.createdAt || now,
        updatedAt: now,
      };
      await saveAppointment(appt);
      showToast(editing ? 'Đã cập nhật lịch hẹn thành công' : 'Đã tạo lịch hẹn thành công');
      setShowForm(false);
      if (!editing) setJustSavedAppt(appt);
    } catch (err) {
      fail(getFriendlyErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const buildPayload = (a: SpaAppointment): IphoneAlarmPayload =>
    buildIphoneAlarmPayload({
      date: a.date,
      time: a.time,
      serviceName: a.serviceName,
      customerName: a.customerName,
      fallbackTitle: a.title,
      leadMinutes: 15,
    });

  /** Phải gọi trực tiếp trong sự kiện bấm (navigator.share cần cử chỉ người dùng) */
  const handleExportCalendar = async (a: SpaAppointment) => {
    const alarmTitle = buildAppointmentAlarmTitle({
      serviceName: a.serviceName,
      customerName: a.customerName,
      time: a.time,
      fallbackTitle: a.title,
    });
    const result = await downloadIcsEvent({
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
    if (result === 'shared') {
      showToast('Đã mở bảng chia sẻ — chọn "Lịch" để thêm sự kiện (nhắc trước 15′)', 'info');
    } else if (result === 'downloaded') {
      showToast('Đang mở Lịch... Nếu không thấy, hãy mở file .ics vừa tải về', 'info');
    } else if (result === 'error') {
      showToast('Không tạo được file lịch. Vui lòng thử lại.', 'error');
    }
  };

  const handleSetIphoneAlarm = (a: SpaAppointment) => {
    const payload = buildPayload(a);
    if (!payload.canUseClockAlarm) {
      showToast(
        payload.isPast
          ? 'Giờ báo thức đã qua.'
          : 'Báo thức chỉ đặt được trong 24h trước giờ hẹn — hãy dùng Lịch iPhone.',
        'info'
      );
      return;
    }
    const opened = triggerIphoneAlarm(payload);
    if (opened) {
      showToast(
        `Đang mở Phím tắt "${IPHONE_SHORTCUT_NAME}" đặt báo thức ${payload.alarmTime}${
          payload.isPreviousDay ? ' (hôm trước)' : ''
        }. Nếu không mở được, xem hướng dẫn cài.`,
        'info'
      );
    }
  };

  /** L14: tìm đúng gói để check-in khi hoàn thành lịch */
  const findPackageForAppointment = (
    a: SpaAppointment
  ): { pkg: CustomerPackage | null; ambiguous: boolean } => {
    if (a.packageId) {
      const exact = packages.find((p) => p.id === a.packageId);
      if (exact && isUsablePackage(exact)) return { pkg: exact, ambiguous: false };
    }

    let custId = a.customerId;
    if (!custId && a.customerPhone) {
      const phone = normalizePhone(a.customerPhone);
      const samePhone = phone ? customers.filter((c) => normalizePhone(c.phone) === phone) : [];
      if (samePhone.length === 1) custId = samePhone[0].id;
    }
    if (!custId) return { pkg: null, ambiguous: false };

    const candidates = packages.filter((p) => p.customerId === custId && isUsablePackage(p));
    if (candidates.length === 0) return { pkg: null, ambiguous: false };

    const svc = normalizeVietnamese(a.serviceName || '');
    if (svc) {
      const sameService = candidates.filter((p) => normalizeVietnamese(p.serviceName) === svc);
      if (sameService.length === 1) return { pkg: sameService[0], ambiguous: false };
      if (sameService.length > 1) return { pkg: null, ambiguous: true };
    }
    if (candidates.length === 1) return { pkg: candidates[0], ambiguous: false };
    return { pkg: null, ambiguous: true };
  };

  const runAction = async (id: string, fn: () => Promise<void>) => {
    if (actionBusyId) return;
    setActionBusyId(id);
    try {
      await fn();
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleComplete = (a: SpaAppointment) =>
    runAction(a.id, async () => {
      const completed: SpaAppointment = {
        ...a,
        status: 'completed',
        updatedAt: new Date().toISOString(),
      };
      await saveAppointment(completed);

      // L15: đã trừ buổi trước đó → không mở check-in lần nữa
      if (a.checkinLogId) {
        showToast('Đã hoàn thành lịch hẹn (buổi đã được trừ trước đó, không trừ lại)', 'info');
        return;
      }

      const { pkg, ambiguous } = findPackageForAppointment(a);
      if (pkg) {
        showToast('Đã hoàn thành lịch hẹn — xác nhận check-in trừ buổi');
        setCheckinCtx({ pkg, appt: completed });
      } else if (ambiguous) {
        showToast('Đã hoàn thành lịch hẹn');
        showToast(
          'Khách có nhiều gói — vui lòng check-in thủ công trong hồ sơ khách nếu cần trừ buổi.',
          'info'
        );
      } else {
        showToast('Đã đánh dấu hoàn thành lịch hẹn');
      }
    });

  const handleCancel = (a: SpaAppointment) => {
    if (!window.confirm(`Hủy lịch hẹn "${a.title}" ngày ${formatDateVN(a.date)}?`)) return;
    runAction(a.id, async () => {
      await saveAppointment({ ...a, status: 'cancelled', updatedAt: new Date().toISOString() });
      showToast('Đã hủy lịch hẹn', 'info');
    });
  };

  const handleReopen = (a: SpaAppointment) => {
    if (
      a.checkinLogId &&
      !window.confirm(
        'Lịch này đã check-in trừ 1 buổi. Mở lại sẽ KHÔNG trừ thêm buổi khi hoàn thành lần nữa. Muốn hoàn tác buổi đã trừ, hãy vào hồ sơ khách.\n\nTiếp tục mở lại?'
      )
    ) {
      return;
    }
    runAction(a.id, async () => {
      await saveAppointment({ ...a, status: 'planned', updatedAt: new Date().toISOString() });
      showToast('Đã mở lại lịch hẹn');
    });
  };

  const handleDelete = (a: SpaAppointment) => {
    if (!window.confirm(`Xóa lịch hẹn "${a.title}" ngày ${formatDateVN(a.date)}?`)) return;
    runAction(a.id, async () => {
      await deleteAppointment(a.id);
      showToast('Đã xóa lịch hẹn', 'info');
    });
  };

  const handleZalo = async (a: SpaAppointment) => {
    if (!a.customerPhone) return;
    try {
      // window.open chạy đồng bộ bên trong trước khi await clipboard
      const copied = await openZaloWithReminder({
        spaName: settings.spaName,
        customerName: a.customerName || 'quý khách',
        phone: a.customerPhone,
        serviceName: a.serviceName || a.title,
        dueDate: a.date,
        timeSlot: a.time,
      });
      showToast(
        copied ? 'Đã copy tin nhắn xác nhận & mở Zalo' : 'Đã mở Zalo (chưa copy được tin nhắn)',
        copied ? 'success' : 'info'
      );
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    }
  };

  /** S3: hàng nút Báo thức / Lịch iPhone theo quy tắc 24 giờ */
  const renderReminderActions = (a: SpaAppointment) => {
    const payload = buildPayload(a);
    if (payload.isPast) return null;
    const alarmLabel = payload.isPreviousDay
      ? `Báo thức (-15′) (${payload.alarmTime} hôm trước)`
      : `Báo thức ${payload.alarmTime} (-15′)`;

    if (payload.canUseClockAlarm) {
      return (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="soft"
            leftIcon={<AlarmClock className="w-4 h-4" />}
            onClick={() => handleSetIphoneAlarm(a)}
          >
            {alarmLabel}
          </Button>
          <Button
            size="sm"
            variant="outline"
            leftIcon={<CalendarPlus className="w-4 h-4" />}
            onClick={() => handleExportCalendar(a)}
          >
            Lịch iPhone (-15′)
          </Button>
        </div>
      );
    }

    return (
      <div className="space-y-1.5">
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="soft"
            leftIcon={<CalendarPlus className="w-4 h-4" />}
            onClick={() => handleExportCalendar(a)}
          >
            Lịch iPhone (-15′)
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled
            aria-disabled
            leftIcon={<AlarmClock className="w-4 h-4" />}
          >
            Báo thức (-15′)
          </Button>
        </div>
        <p className="text-xs text-spa-muted leading-snug">
          Báo thức chỉ đặt được trong 24h trước giờ hẹn — dùng Lịch iPhone.
        </p>
      </div>
    );
  };

  const renderAppointmentCard = (
    a: SpaAppointment,
    kind: 'active' | 'overdue' | 'history' = 'active'
  ) => {
    const displayTitle = buildAppointmentAlarmTitle({
      serviceName: a.serviceName,
      customerName: a.customerName,
      time: a.time,
      fallbackTitle: a.title,
    });
    const busy = actionBusyId === a.id;

    return (
      <Card
        key={a.id}
        className={`space-y-3 ${kind === 'history' ? 'opacity-80' : ''} ${
          kind === 'overdue' ? 'border-amber-300 bg-amber-50/40' : ''
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div
            onClick={() => a.customerId && navigate(`/customers/${a.customerId}`)}
            className={`min-w-0 flex-1 ${a.customerId ? 'cursor-pointer' : ''}`}
          >
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="px-2 py-0.5 rounded-lg bg-spa-rose-soft text-spa-rose-deep text-xs font-bold tabular-nums">
                {a.time}
              </span>
              <span className="text-xs font-semibold text-spa-muted">{formatDateVN(a.date)}</span>
              {kind === 'overdue' && <Badge variant="warning">Quá giờ</Badge>}
              {a.status === 'completed' && <Badge variant="success">Hoàn thành</Badge>}
              {a.status === 'cancelled' && <Badge variant="neutral">Đã hủy</Badge>}
              {a.checkinLogId && <Badge variant="rose">Đã trừ buổi</Badge>}
            </div>
            <p className="font-bold text-sm text-spa-plum mt-1 break-words">{displayTitle}</p>
            {(a.customerName || a.technicianName || a.customerPhone) && (
              <p className="text-xs text-spa-muted mt-0.5 break-words">
                {a.customerName}
                {a.customerPhone ? ` · ${a.customerPhone}` : ''}
                {a.technicianName ? ` · KTV: ${a.technicianName}` : ''}
              </p>
            )}
            {a.note && (
              <p className="text-xs text-spa-muted italic mt-0.5 break-words">{a.note}</p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <IconButton label="Sửa lịch" onClick={() => openEditModal(a)}>
              <Edit3 className="w-4 h-4" />
            </IconButton>
            <IconButton
              label="Xóa lịch"
              variant="danger"
              disabled={busy}
              onClick={() => handleDelete(a)}
            >
              <Trash2 className="w-4 h-4" />
            </IconButton>
          </div>
        </div>

        {kind === 'active' && renderReminderActions(a)}

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-spa-border/70">
          {a.customerPhone && (
            <>
              <Button
                size="sm"
                variant="outline"
                leftIcon={<Phone className="w-4 h-4 text-emerald-600" />}
                onClick={() => {
                  window.location.href = `tel:${a.customerPhone}`;
                }}
              >
                Gọi
              </Button>
              <Button
                size="sm"
                variant="outline"
                leftIcon={<MessageCircle className="w-4 h-4 text-sky-600" />}
                onClick={() => handleZalo(a)}
              >
                Zalo
              </Button>
            </>
          )}
          <div className="ml-auto flex flex-wrap gap-2">
            {kind === 'overdue' && (
              <Button
                size="sm"
                variant="ghost"
                leftIcon={<XCircle className="w-4 h-4" />}
                disabled={busy}
                onClick={() => handleCancel(a)}
              >
                Hủy
              </Button>
            )}
            {a.status === 'planned' ? (
              <Button
                size="sm"
                leftIcon={<CheckCircle2 className="w-4 h-4" />}
                loading={busy}
                onClick={() => handleComplete(a)}
              >
                Hoàn thành
              </Button>
            ) : (
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<RotateCcw className="w-4 h-4" />}
                loading={busy}
                onClick={() => handleReopen(a)}
              >
                Mở lại
              </Button>
            )}
          </div>
        </div>
      </Card>
    );
  };

  const durationOptions = (
    STANDARD_DURATIONS.includes(duration) ? STANDARD_DURATIONS : [...STANDARD_DURATIONS, duration]
  ).map((d) => ({ value: String(d), label: `${d} phút` }));

  const justSavedPayload = justSavedAppt ? buildPayload(justSavedAppt) : null;

  return (
    <MobileShell
      title="Lịch hẹn & Nhắc việc"
      subtitle="Báo thức & Lịch iPhone nhắc trước 15 phút"
      rightAction={
        <Button size="sm" leftIcon={<Plus className="w-4 h-4" />} onClick={openCreateModal}>
          Tạo lịch
        </Button>
      }
    >
      {/* iPhone Alarm Shortcut Setup Tip */}
      <Card
        onClick={() => setShowAlarmGuide(true)}
        className="flex items-center justify-between gap-2 bg-amber-50/70 border-amber-200"
      >
        <div className="flex items-start gap-2 min-w-0">
          <AlarmClock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="text-sm font-bold text-amber-900">Nhắc lịch trên iPhone</p>
            <p className="text-xs text-amber-800/90 leading-snug">
              Báo thức (cần Phím tắt "{IPHONE_SHORTCUT_NAME}") chỉ dùng cho lịch trong 24h tới. Lịch
              xa hơn: dùng Lịch iPhone. Bấm để xem hướng dẫn.
            </p>
          </div>
        </div>
        <HelpCircle className="w-5 h-5 text-amber-700 shrink-0" />
      </Card>

      {/* L16: Overdue planned appointments */}
      {grouped.overdueList.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 px-1">
            <h2 className="text-xs font-bold uppercase tracking-wider text-amber-700">
              Quá giờ – chưa xử lý ({grouped.overdueList.length})
            </h2>
            <Badge variant="warning">Cần xử lý</Badge>
          </div>
          {grouped.overdueList.map((a) => renderAppointmentCard(a, 'overdue'))}
        </div>
      )}

      {/* Today's Appointments */}
      {grouped.todayList.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 px-1">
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
            description="Tạo lịch hẹn gắn với khách hàng và thêm vào Lịch iPhone / Báo thức để nhắc trước 15 phút."
            action={
              <Button size="sm" leftIcon={<Plus className="w-4 h-4" />} onClick={openCreateModal}>
                Tạo lịch hẹn
              </Button>
            }
          />
        ) : (
          grouped.upcomingList.map((a) => renderAppointmentCard(a))
        )}
      </div>

      {/* Past / Completed / Cancelled */}
      {grouped.pastList.length > 0 && (
        <div className="space-y-2.5">
          <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-spa-muted">
            Lịch sử: hoàn thành / đã hủy ({grouped.pastList.length})
          </h2>
          {grouped.pastList.map((a) => renderAppointmentCard(a, 'history'))}
        </div>
      )}

      {/* Create / Edit Appointment Modal */}
      <Modal
        open={showForm}
        onClose={() => setShowForm(false)}
        busy={saving}
        confirmCloseMessage={
          !saving && (customerName.trim() || serviceName.trim() || note.trim())
            ? 'Bạn có thông tin lịch hẹn chưa lưu. Đóng cửa sổ này?'
            : undefined
        }
        title={editing ? 'Chỉnh sửa lịch hẹn' : 'Tạo lịch hẹn mới'}
        footer={
          <div className="space-y-2">
            <FormErrorBanner message={formError} />
            <ModalActions>
              <Button variant="outline" onClick={() => setShowForm(false)} disabled={saving}>
                Hủy
              </Button>
              <Button loading={saving} onClick={() => handleSave()}>
                {editing ? 'Lưu thay đổi' : 'Lưu lịch hẹn'}
              </Button>
            </ModalActions>
          </div>
        }
      >
        <form id="appointment-form" noValidate onSubmit={handleSave} className="space-y-4">
          {customers.length > 0 && (
            <div className="space-y-2">
              <Field label="Chọn khách hàng có sẵn" htmlFor={`${fieldId}-cust-search`}>
                <Input
                  id={`${fieldId}-cust-search`}
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="Tìm tên (không dấu) hoặc SĐT..."
                  leftIcon={<Search className="w-4 h-4" />}
                />
              </Field>
              <Select
                aria-label="Khách hàng"
                value={customerId}
                onChange={(e) => handlePickCustomer(e.target.value)}
              >
                <option value="">-- Khách mới / Nhập tay --</option>
                {customerOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} · {c.phone}
                  </option>
                ))}
              </Select>
            </div>
          )}

          {customerActivePackages.length > 0 && (
            <Field label="Gắn gói liệu trình đang chạy" htmlFor={`${fieldId}-pkg`}>
              <Select
                id={`${fieldId}-pkg`}
                value={packageId}
                onChange={(e) => handlePickPackage(e.target.value)}
              >
                <option value="">-- Dịch vụ lẻ / Không gắn gói --</option>
                {customerActivePackages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.serviceName} (Còn {Math.max(0, p.totalSessions - p.usedSessions)}/
                    {p.totalSessions} buổi)
                  </option>
                ))}
              </Select>
            </Field>
          )}

          <FieldRow>
            <Field label="Tên khách" htmlFor={`${fieldId}-name`}>
              <Input
                id={`${fieldId}-name`}
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="VD: Minh Anh"
                autoComplete="off"
              />
            </Field>
            <Field label="Số điện thoại" htmlFor={`${fieldId}-phone`}>
              <Input
                id={`${fieldId}-phone`}
                type="tel"
                inputMode="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="090xxxxxxx"
                autoComplete="off"
              />
            </Field>
          </FieldRow>

          <FieldRow>
            <Field label="Dịch vụ" htmlFor={`${fieldId}-service`}>
              <Input
                id={`${fieldId}-service`}
                list="amies-appt-services"
                value={serviceName}
                onChange={(e) => setServiceName(e.target.value)}
                placeholder="VD: Làm móng..."
              />
              <datalist id="amies-appt-services">
                {services.map((s) => (
                  <option key={s.id} value={s.name} />
                ))}
              </datalist>
            </Field>
            <Field label="KTV phụ trách" htmlFor={`${fieldId}-tech`}>
              {activeTechs.length > 0 ? (
                <Select
                  id={`${fieldId}-tech`}
                  value={technicianName}
                  onChange={(e) => setTechnicianName(e.target.value)}
                >
                  <option value="">-- Chưa phân --</option>
                  {activeTechs.map((t) => (
                    <option key={t.id} value={t.name}>
                      {t.name}
                    </option>
                  ))}
                  {technicianName && !activeTechs.some((t) => t.name === technicianName) && (
                    <option value={technicianName}>{technicianName}</option>
                  )}
                </Select>
              ) : (
                <Input
                  id={`${fieldId}-tech`}
                  value={technicianName}
                  onChange={(e) => setTechnicianName(e.target.value)}
                  placeholder="VD: KTV Lan"
                />
              )}
            </Field>
          </FieldRow>

          <DatePickerField
            label="Ngày hẹn"
            required
            mode="future"
            value={date}
            onChange={setDate}
          />

          <TimePickerField
            label="Giờ khách đến"
            required
            value={time}
            onChange={setTime}
            date={date}
            busyTimes={busyTimes}
          />

          <Field label="Thời lượng">
            <Segmented
              ariaLabel="Thời lượng"
              value={String(duration)}
              onChange={(v) => setDuration(Number(v))}
              options={durationOptions}
            />
          </Field>

          {/* L17: Soft Conflict Warning */}
          {conflictingAppts.length > 0 && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-700">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <div className="min-w-0">
                <p className="font-bold">Lưu ý trùng khung giờ ({formatDateVN(date)}):</p>
                <p className="break-words">
                  Đã có {conflictingAppts.length} lịch chồng thời gian:{' '}
                  {conflictingAppts
                    .map(
                      (c) =>
                        `${c.time}–${c.durationMinutes || 60}′ (${c.customerName || c.title}${
                          c.technicianName ? `, ${c.technicianName}` : ''
                        })`
                    )
                    .join(', ')}
                </p>
              </div>
            </div>
          )}

          {/* Live Alarm Title Preview */}
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-1">
            <p className="text-xs font-semibold text-amber-800">
              Nhắc trước 15′ lúc {formAlarmInfo.alarmTime}
              {formAlarmInfo.isPreviousDay ? ' (hôm trước)' : ''}
              {!formAlarmInfo.isPast && !formAlarmInfo.canUseClockAlarm
                ? ' · quá 24h: dùng Lịch iPhone'
                : ''}
            </p>
            <p className="text-sm font-bold text-spa-plum break-words">
              {customTitle.trim() || autoTitle}
            </p>
          </div>

          <Field
            label="Tiêu đề tùy chỉnh"
            htmlFor={`${fieldId}-title`}
            hint="Để trống sẽ tự tạo theo dịch vụ, tên khách và giờ hẹn."
          >
            <Input
              id={`${fieldId}-title`}
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder={autoTitle}
            />
          </Field>

          <Field label="Ghi chú" htmlFor={`${fieldId}-note`}>
            <Textarea
              id={`${fieldId}-note`}
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ghi chú yêu cầu riêng..."
            />
          </Field>
        </form>
      </Modal>

      {/* UX3: Post-save Quick Alarm & Calendar Prompt (S3: quy tắc 24 giờ) */}
      <Modal
        open={Boolean(justSavedAppt)}
        onClose={() => setJustSavedAppt(null)}
        title="Đã lưu lịch hẹn!"
      >
        {justSavedAppt && justSavedPayload && (
          <div className="space-y-3">
            <div className="p-3.5 rounded-2xl bg-spa-cream border border-spa-border space-y-1">
              <p className="text-sm font-bold text-spa-plum break-words">{justSavedPayload.label}</p>
              <p className="text-xs text-spa-muted">
                Ngày {formatDateVN(justSavedAppt.date)} • Báo trước 15′ lúc{' '}
                <strong className="text-amber-700">
                  {justSavedPayload.alarmTime}
                  {justSavedPayload.isPreviousDay ? ' hôm trước' : ''}
                </strong>
              </p>
            </div>

            {justSavedPayload.isPast ? (
              <p className="text-xs text-spa-muted">
                Giờ nhắc đã qua nên không cần đặt Báo thức / Lịch iPhone.
              </p>
            ) : justSavedPayload.canUseClockAlarm ? (
              <>
                <p className="text-xs text-spa-muted leading-relaxed">
                  Đặt ngay vào Báo thức hoặc Lịch iPhone để được nhắc kể cả khi đóng app:
                </p>
                <div className="space-y-2">
                  <Button
                    block
                    leftIcon={<AlarmClock className="w-4 h-4" />}
                    onClick={() => {
                      handleSetIphoneAlarm(justSavedAppt);
                      setJustSavedAppt(null);
                    }}
                  >
                    {justSavedPayload.isPreviousDay
                      ? `Báo thức (-15′) (${justSavedPayload.alarmTime} hôm trước)`
                      : `Đặt Báo thức ${justSavedPayload.alarmTime} (-15′)`}
                  </Button>
                  <Button
                    block
                    variant="outline"
                    leftIcon={<CalendarPlus className="w-4 h-4" />}
                    onClick={() => {
                      const appt = justSavedAppt;
                      setJustSavedAppt(null);
                      void handleExportCalendar(appt);
                    }}
                  >
                    Thêm vào Lịch iPhone (-15′)
                  </Button>
                </div>
              </>
            ) : (
              <>
                <p className="text-xs text-spa-muted leading-relaxed">
                  Lịch hẹn còn hơn 24 giờ nữa. Báo thức chỉ đặt được trong 24h trước giờ hẹn — hãy
                  thêm vào <strong>Lịch iPhone</strong> (tự nhắc trước 15 phút đúng ngày).
                </p>
                <Button
                  block
                  leftIcon={<CalendarPlus className="w-4 h-4" />}
                  onClick={() => {
                    const appt = justSavedAppt;
                    setJustSavedAppt(null);
                    void handleExportCalendar(appt);
                  }}
                >
                  Thêm vào Lịch iPhone (-15′)
                </Button>
              </>
            )}
            <Button block variant="ghost" onClick={() => setJustSavedAppt(null)}>
              Để sau
            </Button>
          </div>
        )}
      </Modal>

      {/* iPhone Alarm Shortcut Guide Modal */}
      <Modal
        open={showAlarmGuide}
        onClose={() => setShowAlarmGuide(false)}
        title="Nhắc lịch trên iPhone"
      >
        <div className="space-y-3 text-sm text-spa-plum leading-relaxed break-words">
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
            <p className="font-bold mb-1">Nên dùng cách nào?</p>
            <p>
              • <strong>Lịch iPhone (-15′)</strong>: dùng được cho mọi lịch hẹn, nhắc đúng ngày, trước
              15 phút. Không cần cài gì.
            </p>
            <p>
              • <strong>Báo thức (-15′)</strong>: kêu to hơn nhưng Phím tắt iOS chỉ đặt theo{' '}
              <strong>giờ</strong>, không có ngày → app chỉ cho bấm khi lịch hẹn nằm trong{' '}
              <strong>24 giờ tới</strong>. Lịch hẹn 00:10 sẽ báo lúc 23:55 hôm trước.
            </p>
          </div>
          <p className="text-xs text-spa-muted">
            Cài Phím tắt Báo thức (chỉ 1 lần, khoảng 60 giây):
          </p>
          <ol className="list-decimal pl-5 space-y-2 text-xs">
            <li>
              Mở ứng dụng <strong>Phím tắt (Shortcuts)</strong> → bấm dấu <strong>+</strong> → đặt
              tên chính xác là{' '}
              <code className="px-1.5 py-0.5 rounded bg-spa-rose-soft text-spa-rose-deep font-bold">
                {IPHONE_SHORTCUT_NAME}
              </code>
            </li>
            <li>
              Thêm tác vụ <strong>Tách văn bản (Split Text)</strong>: chọn{' '}
              <em>Đầu vào Phím tắt (Shortcut Input)</em>, tách theo <strong>Tùy chỉnh</strong>, nhập
              dấu <code className="px-1 py-0.5 rounded bg-spa-cream border">|</code>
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
          <p className="p-3 rounded-xl bg-spa-cream border border-spa-border text-xs text-spa-muted">
            Nếu bấm Báo thức mà iPhone không mở Phím tắt, kiểm tra lại tên phím tắt đúng là "
            {IPHONE_SHORTCUT_NAME}". Bạn luôn có thể dùng <strong>Lịch iPhone (-15′)</strong> thay
            thế.
          </p>
          <Button block variant="outline" onClick={() => setShowAlarmGuide(false)}>
            Đã hiểu
          </Button>
        </div>
      </Modal>

      <CheckinModal
        open={Boolean(checkinCtx)}
        onClose={() => setCheckinCtx(null)}
        pkg={checkinCtx?.pkg ?? null}
        technicians={settings.technicians}
        onConfirm={async (input) => {
          const ctx = checkinCtx;
          const { log } = await checkinSession(input);
          showToast('Đã check-in trừ 1 buổi từ lịch hẹn');
          // L15: lưu checkinLogId để không trừ 2 lần khi Mở lại → Hoàn thành
          if (ctx) {
            try {
              await saveAppointment({
                ...ctx.appt,
                status: 'completed',
                checkinLogId: log.id,
                updatedAt: new Date().toISOString(),
              });
            } catch (err) {
              showToast(
                `Đã trừ buổi nhưng chưa lưu được liên kết vào lịch hẹn: ${getFriendlyErrorMessage(err)}`,
                'error'
              );
            }
          }
        }}
      />
    </MobileShell>
  );
}
