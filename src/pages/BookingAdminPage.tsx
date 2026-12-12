import { useMemo, useState, type FormEvent } from 'react';
import { CalendarPlus, Plus, Trash2, CheckCircle2 } from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { Card } from '../components/ui/Card';
import { useApp } from '../store/AppContext';
import { useToast } from '../components/ui/Toast';
import { downloadIcsEvent } from '../services/icsService';
import { generateId, todayISO } from '../utils/format';
import type { SpaAppointment } from '../types/models';

export function BookingAdminPage() {
  const { appointments, settings, saveAppointment, deleteAppointment } = useApp();
  const { showToast } = useToast();
  const [title, setTitle] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [serviceName, setServiceName] = useState('');
  const [date, setDate] = useState(todayISO());
  const [time, setTime] = useState('09:00');
  const [note, setNote] = useState('');
  const [duration, setDuration] = useState(60);
  const upcoming = useMemo(() => appointments.filter((a) => a.status === 'planned'), [appointments]);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const now = new Date().toISOString();
    const appointment: SpaAppointment = {
      id: generateId('appt'), title: title.trim(), date, time, durationMinutes: duration,
      customerName: customerName.trim() || undefined, customerPhone: phone.trim() || undefined,
      serviceName: serviceName.trim() || undefined, note: note.trim() || undefined,
      status: 'planned', createdAt: now, updatedAt: now,
    };
    await saveAppointment(appointment);
    setTitle(''); setCustomerName(''); setPhone(''); setServiceName(''); setNote('');
    showToast('Đã lưu lịch nhắc nội bộ');
  };

  const exportCalendar = (a: SpaAppointment) => downloadIcsEvent({
    uid: a.id, title: a.title,
    description: [a.customerName && `Khách: ${a.customerName}`, a.customerPhone && `SĐT: ${a.customerPhone}`, a.serviceName && `Dịch vụ: ${a.serviceName}`, a.note].filter(Boolean).join('\n'),
    location: settings.spaAddress, date: a.date, timeSlot: a.time, durationMinutes: a.durationMinutes,
  });

  return <MobileShell title="Lịch nhắc nội bộ" subtitle="Lịch do admin tạo, nhắc trước 15 phút">
    <Card>
      <form onSubmit={create} className="space-y-3">
        <h2 className="text-sm font-bold text-spa-plum">Tạo lịch hẹn</h2>
        <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Tiêu đề lịch hẹn" className="w-full px-3 py-2.5 rounded-xl border border-spa-border text-sm" />
        <div className="grid grid-cols-2 gap-2">
          <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Tên khách (không bắt buộc)" className="min-w-0 px-3 py-2 rounded-xl border border-spa-border text-xs" />
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Số điện thoại" className="min-w-0 px-3 py-2 rounded-xl border border-spa-border text-xs" />
        </div>
        <input value={serviceName} onChange={(e) => setServiceName(e.target.value)} placeholder="Dịch vụ / ghi chú ngắn" className="w-full px-3 py-2 rounded-xl border border-spa-border text-xs" />
        <div className="grid grid-cols-3 gap-2">
          <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="min-w-0 px-2 py-2 rounded-xl border border-spa-border text-xs" />
          <input type="time" required value={time} onChange={(e) => setTime(e.target.value)} className="min-w-0 px-2 py-2 rounded-xl border border-spa-border text-xs" />
          <select value={duration} onChange={(e) => setDuration(Number(e.target.value))} className="min-w-0 px-2 py-2 rounded-xl border border-spa-border text-xs"><option value={30}>30 phút</option><option value={60}>60 phút</option><option value={90}>90 phút</option><option value={120}>120 phút</option></select>
        </div>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ghi chú thêm" rows={2} className="w-full px-3 py-2 rounded-xl border border-spa-border text-xs" />
        <button className="w-full py-2.5 rounded-xl bg-spa-rose text-white text-sm font-semibold flex items-center justify-center gap-2"><Plus size={16}/>Tạo lịch nhắc</button>
      </form>
    </Card>
    <div className="space-y-2">
      <h2 className="px-1 text-sm font-bold text-spa-plum">Lịch sắp tới ({upcoming.length})</h2>
      {upcoming.map((a) => <Card key={a.id} className="space-y-2">
        <div className="flex justify-between gap-3"><div><p className="font-bold text-sm text-spa-plum">{a.title}</p><p className="text-xs text-spa-muted">{a.date} · {a.time} · {a.durationMinutes} phút</p>{a.customerName && <p className="text-xs mt-1">{a.customerName}{a.customerPhone ? ` · ${a.customerPhone}` : ''}</p>}{a.serviceName && <p className="text-xs text-spa-muted">{a.serviceName}</p>}</div><button aria-label="Xóa lịch" onClick={() => deleteAppointment(a.id)} className="text-red-500 p-1"><Trash2 size={16}/></button></div>
        {a.note && <p className="text-xs text-spa-muted">{a.note}</p>}
        <div className="flex gap-2"><button onClick={() => exportCalendar(a)} className="flex-1 py-2 rounded-xl bg-spa-rose-soft text-spa-rose-deep text-xs font-semibold flex items-center justify-center gap-1"><CalendarPlus size={15}/>Thêm vào Lịch iPhone · nhắc 15′</button><button onClick={async () => { await saveAppointment({...a,status:'completed',updatedAt:new Date().toISOString()}); showToast('Đã hoàn tất lịch hẹn'); }} aria-label="Đánh dấu hoàn tất" className="px-3 rounded-xl border border-spa-border text-spa-muted"><CheckCircle2 size={16}/></button></div>
      </Card>)}
      {!upcoming.length && <Card><p className="text-sm text-spa-muted text-center py-4">Chưa có lịch hẹn sắp tới.</p></Card>}
    </div>
  </MobileShell>;
}
