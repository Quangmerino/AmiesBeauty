import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInitialServiceAction,
  createEmptyInitialServiceDraft,
  hasInitialServiceInput,
  validateInitialServiceDraft,
} from '../src/utils/initialService.ts';
import { stripUndefined } from '../src/utils/firestore.ts';

const TODAY = '2026-12-22';
const CUSTOMER = { id: 'cust_1', fullName: 'Nguyễn Minh Anh' };

test('empty initial service draft is treated as no input', () => {
  const draft = createEmptyInitialServiceDraft(TODAY);
  assert.equal(hasInitialServiceInput(draft), false);
});

test('single_service paid in full builds quick_sale for income statistics with zero debt', () => {
  const draft = {
    ...createEmptyInitialServiceDraft(TODAY, 'skincare', 'KTV Lan'),
    mode: 'single_service' as const,
    serviceName: 'Lấy nhân mụn chuẩn y khoa',
    totalPrice: 350_000,
    paidAmount: 350_000,
    method: 'transfer' as const,
    date: TODAY,
  };

  assert.equal(validateInitialServiceDraft(draft, TODAY), null);

  const action = buildInitialServiceAction(CUSTOMER, draft);
  assert.equal(action.kind, 'quick_sale');
  assert.equal(action.remainingDebt, 0);
  assert.equal(action.paidAmount, 350_000);
  assert.equal(action.quickSale?.type, 'single_service');
  assert.equal(action.quickSale?.serviceCategory, 'skincare');
  assert.equal(action.quickSale?.amount, 350_000);
  assert.equal(action.quickSale?.customerId, 'cust_1');
  assert.equal(action.quickSale?.technicianName, 'KTV Lan');
});

test('single_service partially paid creates both income payment and debt record', () => {
  const draft = {
    ...createEmptyInitialServiceDraft(TODAY, 'nail', 'KTV Mai'),
    mode: 'single_service' as const,
    serviceName: 'Làm Nail thiết kế',
    totalPrice: 500_000,
    paidAmount: 200_000,
    method: 'cash' as const,
    date: TODAY,
    debtDueDate: '2026-12-30',
  };

  assert.equal(validateInitialServiceDraft(draft, TODAY), null);

  const action = buildInitialServiceAction(CUSTOMER, draft);
  assert.equal(action.kind, 'package_or_debt');
  assert.equal(action.paidAmount, 200_000);
  assert.equal(action.remainingDebt, 300_000);
  assert.equal(action.pkg?.kind, 'debt');
  assert.equal(action.pkg?.totalPrice, 500_000);
  assert.equal(action.pkg?.paidAmount, 200_000);
  assert.equal(action.pkg?.debtDueDate, '2026-12-30');
  assert.equal(action.initialPayment?.amount, 200_000);
  assert.equal(action.initialPayment?.method, 'cash');

  // Ensure Firestore payload has zero undefined values
  const cleanedPkg = stripUndefined(action.pkg!);
  assert.equal(Object.values(cleanedPkg).includes(undefined), false);
});

test('package with partial payment and session #1 builds package, income payment, debt, and initial session', () => {
  const draft = {
    ...createEmptyInitialServiceDraft(TODAY, 'hair_removal', 'KTV Lan'),
    mode: 'package' as const,
    serviceName: 'Triệt lông nách Diode Laser',
    totalSessions: 10,
    cycleDays: 25,
    doFirstSessionNow: true,
    totalPrice: 1_500_000,
    paidAmount: 750_000,
    method: 'transfer' as const,
    date: TODAY,
  };

  assert.equal(validateInitialServiceDraft(draft, TODAY), null);

  const action = buildInitialServiceAction(CUSTOMER, draft);
  assert.equal(action.kind, 'package_or_debt');
  assert.equal(action.paidAmount, 750_000);
  assert.equal(action.remainingDebt, 750_000);
  assert.equal(action.pkg?.usedSessions, 1);
  assert.equal(action.pkg?.totalSessions, 10);
  assert.equal(action.pkg?.status, 'active');
  assert.equal(action.pkg?.nextDueDate, '2027-01-16');
  assert.equal(action.initialPayment?.amount, 750_000);
  assert.equal(action.initialSession?.technicianName, 'KTV Lan');
});

test('validation rejects paidAmount greater than totalPrice and future dates', () => {
  const overpaid = {
    ...createEmptyInitialServiceDraft(TODAY),
    serviceName: 'Gội đầu dưỡng sinh',
    totalPrice: 200_000,
    paidAmount: 250_000,
  };
  assert.match(validateInitialServiceDraft(overpaid, TODAY) || '', /không được lớn hơn/);

  const futureDate = {
    ...createEmptyInitialServiceDraft(TODAY),
    serviceName: 'Gội đầu dưỡng sinh',
    totalPrice: 200_000,
    paidAmount: 200_000,
    date: '2026-12-25',
  };
  assert.match(validateInitialServiceDraft(futureDate, TODAY) || '', /tương lai/);
});
