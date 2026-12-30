import type {
  CustomerPackage,
  ServiceCategory,
  ServiceTemplate,
  SpaProduct,
} from '../types/models';
import { generateId, normalizeVietnamese } from './format.ts';

export type DebtCategory = 'single_service' | 'product' | 'other';

export interface DebtDraft {
  debtType: DebtCategory;
  title: string;
  totalPrice: number;
  paidAmount: number;
  method: 'transfer' | 'cash';
  purchasedAt: string;
  debtDueDate: string;
  notes: string;
}

export function createEmptyDebtDraft(today: string): DebtDraft {
  return {
    debtType: 'single_service',
    title: '',
    totalPrice: 0,
    paidAmount: 0,
    method: 'transfer',
    purchasedAt: today,
    debtDueDate: '',
    notes: '',
  };
}

export function findSuggestedDebtItem(
  name: string,
  kind: DebtCategory,
  services: ServiceTemplate[],
  products: SpaProduct[]
): { price: number; category: ServiceCategory } | null {
  const norm = normalizeVietnamese(name);
  if (!norm) return null;
  if (kind === 'single_service') {
    const s = services.find((x) => normalizeVietnamese(x.name) === norm);
    return s ? { price: s.defaultPrice, category: s.category } : null;
  }
  if (kind === 'product') {
    const p = products.find((x) => normalizeVietnamese(x.name) === norm);
    return p ? { price: p.price, category: 'other' } : null;
  }
  return null;
}

export function validateDebtDraft(draft: DebtDraft, today: string): string | null {
  if (!draft.title.trim()) {
    return 'Vui lòng nhập nội dung khoản nợ (VD: Serum B5, Làm Nail...).';
  }
  if (!Number.isInteger(draft.totalPrice) || draft.totalPrice < 1000) {
    return 'Tổng số tiền công nợ phải từ 1.000đ trở lên.';
  }
  if (!Number.isInteger(draft.paidAmount) || draft.paidAmount < 0) {
    return 'Số tiền đã trả trước không hợp lệ.';
  }
  if (draft.paidAmount >= draft.totalPrice) {
    return 'Số tiền đã trả trước phải nhỏ hơn tổng tiền để còn công nợ.';
  }
  if (!draft.purchasedAt) {
    return 'Vui lòng chọn ngày ghi nợ.';
  }
  if (draft.purchasedAt > today) {
    return 'Ngày ghi nợ không được ở tương lai.';
  }
  if (draft.debtDueDate && draft.debtDueDate < draft.purchasedAt) {
    return 'Hạn hẹn trả phải từ ngày ghi nợ trở đi.';
  }
  return null;
}

export function buildDebtRecords(
  customerId: string,
  draft: DebtDraft,
  services: ServiceTemplate[],
  products: SpaProduct[]
): {
  pkg: CustomerPackage;
  initialPayment?: {
    amount: number;
    method: 'transfer' | 'cash';
    paidAt: string;
    note?: string;
  };
  remainingDebt: number;
} {
  const cleanTitle = draft.title.trim();
  const matched = findSuggestedDebtItem(cleanTitle, draft.debtType, services, products);

  const pkg: CustomerPackage = {
    id: generateId('debt'),
    customerId,
    kind: 'debt',
    serviceName: cleanTitle,
    category: matched?.category || 'other',
    cycleDays: 0,
    totalSessions: 1,
    usedSessions: 1,
    totalPrice: draft.totalPrice,
    paidAmount: draft.paidAmount,
    purchasedAt: draft.purchasedAt,
    debtDueDate: draft.debtDueDate || undefined,
    status: 'completed',
    notes: draft.notes.trim() || undefined,
  };

  const initialPayment =
    draft.paidAmount > 0
      ? {
          amount: draft.paidAmount,
          method: draft.method,
          paidAt: draft.purchasedAt,
          note: `Trả trước khi ghi nợ: ${cleanTitle}`,
        }
      : undefined;

  return {
    pkg,
    initialPayment,
    remainingDebt: Math.max(0, draft.totalPrice - draft.paidAmount),
  };
}
