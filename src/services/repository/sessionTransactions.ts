import { addDaysISO, todayISO } from '../../utils/format.ts';
import { doc, type Firestore, type Transaction } from 'firebase/firestore';
import type { CustomerPackage, CustomerPhoto, SessionLog, SpaAppointment } from '../../types/models';
import { stripUndefined } from '../../utils/firestore.ts';

export async function checkin(
  db: Firestore, tx: Transaction, expected: CustomerPackage, log: SessionLog,
  photos: CustomerPhoto[], appointment?: SpaAppointment
) {
  const pkgRef = doc(db, 'packages', expected.id);
  const logRef = doc(db, 'sessionLogs', log.id);
  const current = (await tx.get(pkgRef)).data() as CustomerPackage | undefined;
  if (!current || current.id !== log.packageId || current.customerId !== log.customerId ||
      current.kind === 'debt' || current.status !== 'active' ||
      current.usedSessions >= current.totalSessions || current.status !== expected.status ||
      current.totalSessions !== expected.totalSessions || current.cycleDays !== expected.cycleDays ||
      current.usedSessions !== expected.usedSessions || current.usedSessions + 1 !== log.sessionNumber) {
    throw new Error('Gói đã thay đổi hoặc hết buổi. Vui lòng tải lại trước khi check-in.');
  }
  if ((await tx.get(logRef)).exists()) throw new Error('Buổi này đã được ghi nhận.');
  let linked: SpaAppointment | undefined;
  if (appointment) {
    const ref = doc(db, 'appointments', appointment.id);
    const saved = (await tx.get(ref)).data() as SpaAppointment | undefined;
    if (!saved || saved.status !== 'completed' || saved.checkinLogId ||
        saved.updatedAt !== appointment.updatedAt ||
        (saved.customerId && saved.customerId !== current.customerId) ||
        (saved.packageId && saved.packageId !== current.id)) {
      throw new Error('Lịch đã thay đổi hoặc đã trừ buổi. Vui lòng tải lại.');
    }
    linked = { ...saved, checkinLogId: log.id, updatedAt: log.createdAt };
    tx.update(ref, { checkinLogId: log.id, updatedAt: log.createdAt });
  }

  const done = log.sessionNumber === current.totalSessions;
  const pkg: CustomerPackage = {
    ...current, usedSessions: log.sessionNumber, status: done ? 'completed' : 'active',
    nextDueDate: done ? undefined : log.nextSuggestedDate,
    lastRemindedAt: undefined, snoozedUntil: undefined, pausedAt: undefined,
  };
  tx.update(pkgRef, {
    usedSessions: pkg.usedSessions, status: pkg.status, nextDueDate: pkg.nextDueDate ?? null,
    lastRemindedAt: null, snoozedUntil: null, pausedAt: null,
  });
  tx.set(logRef, stripUndefined(log));
  for (const photo of photos) {
    tx.set(doc(db, 'customers', current.customerId, 'photos', photo.id), stripUndefined(photo));
  }
  return { pkg, linked };
}

// Không cho một tab cũ ghi đè liên kết sau check-in hoặc hoàn tác.
export function assertCurrentAppointment(saved?: SpaAppointment, previous?: SpaAppointment) {
  if (saved?.id !== previous?.id || saved?.updatedAt !== previous?.updatedAt ||
      (saved?.customerId ?? null) !== (previous?.customerId ?? null) ||
      (saved?.packageId ?? null) !== (previous?.packageId ?? null) ||
      (saved?.checkinLogId ?? null) !== (previous?.checkinLogId ?? null) ||
      saved?.status !== previous?.status) {
    throw new Error('Lịch đã được thay đổi hoặc xóa trên thiết bị khác. Vui lòng tải lại.');
  }
}

export async function writeAppointment(
  db: Firestore, tx: Transaction, value: SpaAppointment, previous?: SpaAppointment
) {
  const ref = doc(db, 'appointments', value.id);
  const saved = (await tx.get(ref)).data() as SpaAppointment | undefined;
  if ((saved?.checkinLogId ?? null) !== (value.checkinLogId ?? null) ||
      (saved?.checkinLogId && (saved.customerId !== value.customerId || saved.packageId !== value.packageId))) {
    throw new Error('Liên kết buổi đã thay đổi. Tải lại lịch hoặc hoàn tác trước khi đổi gói.');
  }
  assertCurrentAppointment(saved, previous);
  tx.set(ref, stripUndefined(value));
}

export async function undoCheckin(
  db: Firestore, tx: Transaction, expected: SessionLog, previousId: string | undefined,
  photoIds: string[], appointmentIds: string[]
) {
  const logRef = doc(db, 'sessionLogs', expected.id);
  const pkgRef = doc(db, 'packages', expected.packageId);
  const log = (await tx.get(logRef)).data() as SessionLog | undefined;
  const pkg = (await tx.get(pkgRef)).data() as CustomerPackage | undefined;
  if (!log || !pkg || log.id !== expected.id || log.packageId !== pkg.id ||
      log.customerId !== expected.customerId || pkg.customerId !== expected.customerId ||
      log.sessionNumber !== expected.sessionNumber || log.sessionNumber !== pkg.usedSessions ||
      log.sessionNumber < 1 || pkg.kind === 'debt') {
    throw new Error('Chỉ hoàn tác được buổi mới nhất còn tồn tại. Vui lòng tải lại.');
  }
  const previous = previousId
    ? (await tx.get(doc(db, 'sessionLogs', previousId))).data() as SessionLog | undefined
    : undefined;
  if (previousId && (!previous || previous.packageId !== pkg.id ||
      previous.customerId !== pkg.customerId || previous.sessionNumber !== log.sessionNumber - 1)) {
    throw new Error('Lịch sử buổi đã thay đổi. Vui lòng tải lại.');
  }

  const photos = photoIds.map(id => doc(db, 'customers', pkg.customerId, 'photos', id));
  const appointments = appointmentIds.map(id => doc(db, 'appointments', id));
  const snapshots = await Promise.all([...photos, ...appointments].map(ref => tx.get(ref)));
  const next: CustomerPackage = {
    ...pkg, usedSessions: pkg.usedSessions - 1,
    status: pkg.status === 'paused' ? 'paused' : 'active',
    nextDueDate: previous?.nextSuggestedDate ||
      (previous ? addDaysISO(previous.date, pkg.cycleDays) : todayISO()),
  };
  tx.update(pkgRef, { usedSessions: next.usedSessions, status: next.status, nextDueDate: next.nextDueDate });
  tx.delete(logRef);
  photos.forEach((ref, i) => {
    if (snapshots[i].data()?.sessionLogId === log.id) tx.delete(ref);
  });
  const unlinked: SpaAppointment[] = [];
  appointments.forEach((ref, i) => {
    const saved = snapshots[photos.length + i].data() as SpaAppointment | undefined;
    if (saved?.checkinLogId !== log.id) return;
    const updatedAt = new Date().toISOString();
    tx.update(ref, { checkinLogId: null, updatedAt });
    unlinked.push({ ...saved, checkinLogId: undefined, updatedAt });
  });
  return { pkg: next, unlinked };
}

// Sửa thông tin hoặc bảo lưu gói không được ghi đè số dư và buổi từ tab cũ.
export async function editPackage(db: Firestore, tx: Transaction, value: CustomerPackage) {
  const ref = doc(db, 'packages', value.id);
  const current = (await tx.get(ref)).data() as CustomerPackage | undefined;
  if (!current || current.customerId !== value.customerId ||
      current.paidAmount !== value.paidAmount || current.usedSessions !== value.usedSessions) {
    throw new Error('Gói đã thay đổi. Vui lòng tải lại trước khi sửa.');
  }
  tx.set(ref, stripUndefined(value));
}
