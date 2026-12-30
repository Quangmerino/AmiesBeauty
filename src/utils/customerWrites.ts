import { technicianIndex } from './commission.ts';
import type { Customer, CustomerPackage, PaymentRecord, PaymentType, ServiceCategory, SessionLog, Technician } from '../types/models';
import type { WriteOp } from '../services/repository/types';
import type { BuiltInitialServiceAction } from './initialService';
import { generateId } from './format.ts';

export interface QuickSaleInput {
  paymentId?: string;
  type: Exclude<PaymentType, 'package'>;
  serviceCategory?: ServiceCategory;
  itemName: string;
  amount: number;
  method: 'cash' | 'transfer';
  paidAt: string;
  customerId?: string;
  customerName?: string;
  technicianName?: string;
  note?: string;
}

export function quickSaleRecord(input: QuickSaleInput, technicians: Technician[] = []): PaymentRecord {
  const amount = input.amount;
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('Số tiền phải lớn hơn 0.');
  const techName = input.technicianName?.trim() || undefined;
  const matchedTech = techName ? technicianIndex(technicians).get(techName.toLowerCase()) : undefined;
  const record: PaymentRecord = {
    id: input.paymentId || generateId('pay'),
    type: input.type,
    ...(input.type === 'single_service' && input.serviceCategory
      ? { serviceCategory: input.serviceCategory }
      : {}),
    itemName: input.itemName.trim(),
    amount,
    method: input.method,
    paidAt: input.paidAt,
    customerId: input.customerId || undefined,
    customerName: input.customerName?.trim() || undefined,
    technicianId: matchedTech?.id,
    technicianName: techName,
    note: input.note?.trim() || undefined,
  };
  return record;
}

export function packageWrites(
  pkg: CustomerPackage, customerName?: string, technicians: Technician[] = [],
  initialPayment?: BuiltInitialServiceAction['initialPayment'],
  initialSession?: BuiltInitialServiceAction['initialSession']
) {
  const ops: WriteOp[] = [{ type: 'set', path: ['packages', pkg.id], data: pkg }];
  let createdPayment: PaymentRecord | null = null;
  let createdLog: SessionLog | null = null;

  if (initialPayment && initialPayment.amount > 0) {
    createdPayment = {
      id: generateId('pay'),
      packageId: pkg.id,
      customerId: pkg.customerId,
      customerName,
      type: 'package',
      itemName: pkg.serviceName,
      amount: Math.min(initialPayment.amount, pkg.totalPrice),
      method: initialPayment.method,
      paidAt: initialPayment.paidAt,
      note: initialPayment.note || 'Thanh toán khi mở gói',
    };
    ops.push({ type: 'set', path: ['payments', createdPayment.id], data: createdPayment });
  }

  if (initialSession && pkg.usedSessions > 0) {
    const techName = initialSession.technicianName?.trim() || undefined;
    const matchedTech = techName ? technicianIndex(technicians).get(techName.toLowerCase()) : undefined;
    createdLog = {
      id: generateId('log'),
      packageId: pkg.id,
      customerId: pkg.customerId,
      sessionNumber: 1,
      date: pkg.purchasedAt,
      technicianId: matchedTech?.id,
      technicianName: techName,
      skinStatusNote:
        initialSession.skinStatusNote?.trim() || 'Thực hiện buổi đầu tiên khi mở gói.',
      nextSuggestedDate: pkg.nextDueDate,
      createdAt: new Date().toISOString(),
    };
    ops.push({ type: 'set', path: ['sessionLogs', createdLog.id], data: createdLog });
  }

  return { ops, createdPayment, createdLog };
}

export function customerWrites(customer: Customer, action?: BuiltInitialServiceAction, technicians: Technician[] = []) {
  const { skinPhotos = [], ...light } = customer;
  if (skinPhotos.reduce((size, photo) => size + photo.dataUrl.length, 0) > 7 * 1024 ** 2) {
    throw new Error('Ảnh vượt 7 MiB. Giảm số ảnh và thêm các ảnh còn lại sau khi lưu hồ sơ.');
  }
  const ops: WriteOp[] = [{ type: 'set', path: ['customers', customer.id], data: light }];
  for (const photo of skinPhotos) {
    ops.push({ type: 'set', path: ['customers', customer.id, 'photos', photo.id], data: photo });
  }
  if (action?.kind === 'quick_sale') {
    if (!action.quickSale || action.quickSale.customerId !== customer.id) {
      throw new Error('Phiếu thu không khớp với hồ sơ khách.');
    }
    const createdPayment = quickSaleRecord(action.quickSale, technicians);
    ops.push({ type: 'set', path: ['payments', createdPayment.id], data: createdPayment });
    return { ops, light, createdPayment, createdLog: null };
  }
  if (action) {
    if (!action.pkg || action.pkg.customerId !== customer.id ||
        action.pkg.paidAmount !== (action.initialPayment?.amount ?? 0)) {
      throw new Error('Gói hoặc số tiền không khớp với hồ sơ khách.');
    }
    const batch = packageWrites(action.pkg, customer.fullName, technicians, action.initialPayment, action.initialSession);
    return { ...batch, light, ops: [...ops, ...batch.ops] };
  }
  return { ops, light, createdPayment: null, createdLog: null };
}

/** Chỉ gửi các trường của form đã thay đổi. undefined nghĩa là xóa giá trị cũ. */
export function profileChanges(initial: Customer, next: Customer): Partial<Customer> {
  const keys = [
    'fullName', 'phone', 'birthday', 'source', 'allergies', 'serviceGroups', 'serviceDetails',
    'skinConditions', 'pathologyNotes', 'treatmentProtocol', 'homecareNotes', 'deviceSettings',
  ] as const;
  const changed = keys.filter(key => JSON.stringify(initial[key]) !== JSON.stringify(next[key]));
  if (!changed.length) return {};
  return { ...Object.fromEntries(changed.map(key => [key, next[key]])), updatedAt: next.updatedAt };
}
