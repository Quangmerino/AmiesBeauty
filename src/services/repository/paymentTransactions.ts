import { doc, type Firestore, type Transaction } from 'firebase/firestore';
import type { CustomerPackage, PaymentRecord } from '../../types/models';
import { stripUndefined } from '../../utils/firestore.ts';

export async function collectPayment(
  db: Firestore, tx: Transaction, expected: CustomerPackage, payment: PaymentRecord
): Promise<CustomerPackage> {
  const pkgRef = doc(db, 'packages', expected.id);
  const paymentRef = doc(db, 'payments', payment.id);
  const snap = await tx.get(pkgRef);
  if (!snap.exists()) throw new Error('Gói đã bị xóa. Vui lòng tải lại.');
  const current = snap.data() as CustomerPackage;
  if (current.customerId !== expected.customerId || payment.customerId !== current.customerId ||
      payment.packageId !== expected.id || current.id !== expected.id) {
    throw new Error('Phiếu thu không khớp với khách và gói.');
  }
  const debt = current.totalPrice - current.paidAmount;
  if (current.paidAmount !== expected.paidAmount || current.totalPrice !== expected.totalPrice) {
    throw new Error('Số dư đã thay đổi. Còn nợ ' + debt.toLocaleString('vi-VN') +
      ' ₫. Vui lòng tải lại và xác nhận lại số tiền.');
  }
  if (!Number.isSafeInteger(payment.amount) || payment.amount <= 0 ||
      !Number.isSafeInteger(debt) || payment.amount > debt) {
    throw new Error('Số tiền thu phải lớn hơn 0 và không vượt quá dư nợ.');
  }
  if ((await tx.get(paymentRef)).exists()) throw new Error('Phiếu thu đã tồn tại. Vui lòng tải lại.');
  const paidAmount = current.paidAmount + payment.amount;
  tx.update(pkgRef, { paidAmount });
  tx.set(paymentRef, stripUndefined(payment));
  return { ...current, paidAmount };
}

export async function cancelPayment(
  db: Firestore, tx: Transaction, expected: PaymentRecord
): Promise<CustomerPackage | null> {
  const ref = doc(db, 'payments', expected.id);
  const snap = await tx.get(ref);
  if (!snap.exists()) throw new Error('Phiếu đã bị xóa. Vui lòng tải lại.');
  const pay = snap.data() as PaymentRecord;
  if (pay.id !== expected.id || pay.amount !== expected.amount ||
      pay.customerId !== expected.customerId || pay.packageId !== expected.packageId ||
      !!pay.orphaned !== !!expected.orphaned || pay.paidAt !== expected.paidAt ||
      pay.method !== expected.method || !Number.isSafeInteger(pay.amount) || pay.amount <= 0) {
    throw new Error('Phiếu thu đã thay đổi. Vui lòng tải lại và kiểm tra.');
  }

  let updated: CustomerPackage | null = null;
  if (pay.packageId && !pay.orphaned) {
    const pkgRef = doc(db, 'packages', pay.packageId);
    const pkg = (await tx.get(pkgRef)).data() as CustomerPackage | undefined;
    if (!pkg || pkg.id !== pay.packageId || pkg.customerId !== pay.customerId ||
        !Number.isSafeInteger(pkg.paidAmount) || pkg.paidAmount < pay.amount) {
      throw new Error('Gói hoặc số tiền đã trả không khớp. Hãy đối soát trước khi xóa.');
    }
    updated = { ...pkg, paidAmount: pkg.paidAmount - pay.amount };
    tx.update(pkgRef, { paidAmount: updated.paidAmount });
  }
  tx.delete(ref);
  return updated;
}
