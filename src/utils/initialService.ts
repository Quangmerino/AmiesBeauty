import type {
  CustomerPackage,
  CustomerServiceGroup,
  ServiceCategory,
  ServiceTemplate,
  SpaProduct,
} from '../types/models';
import { addDaysISO, generateId, normalizeVietnamese } from './format.ts';

export type InitialServiceMode = 'single_service' | 'package' | 'product';

export interface InitialServiceDraft {
  mode: InitialServiceMode;
  selectedTemplateId: string;
  serviceName: string;
  category: ServiceCategory;
  totalSessions: number;
  cycleDays: number;
  doFirstSessionNow: boolean;
  totalPrice: number;
  paidAmount: number;
  /** True khi người dùng đã tự sửa số tiền đã trả (không tự đồng bộ theo giá tiền nữa) */
  paidTouched: boolean;
  method: 'transfer' | 'cash';
  date: string;
  debtDueDate: string;
  technicianName: string;
  notes: string;
}

export function mapServiceGroupToCategory(group?: CustomerServiceGroup): ServiceCategory {
  switch (group) {
    case 'hair_removal':
      return 'hair_removal';
    case 'hair_wash':
      return 'hair_wash';
    case 'nail':
      return 'nail';
    case 'lash':
      return 'lash';
    case 'skincare':
    default:
      return 'skincare';
  }
}

export function createEmptyInitialServiceDraft(
  today: string,
  defaultCategory: ServiceCategory = 'skincare',
  defaultTech = ''
): InitialServiceDraft {
  return {
    mode: 'single_service',
    selectedTemplateId: '',
    serviceName: '',
    category: defaultCategory,
    totalSessions: 10,
    cycleDays: 25,
    doFirstSessionNow: true,
    totalPrice: 0,
    paidAmount: 0,
    paidTouched: false,
    method: 'transfer',
    date: today,
    debtDueDate: '',
    technicianName: defaultTech,
    notes: '',
  };
}

export function hasInitialServiceInput(draft: InitialServiceDraft): boolean {
  return Boolean(
    draft.serviceName.trim() || draft.totalPrice > 0 || draft.paidAmount > 0
  );
}

export function findSuggestedServiceItem(
  name: string,
  mode: InitialServiceMode,
  services: ServiceTemplate[],
  products: SpaProduct[]
): {
  price: number;
  category: ServiceCategory;
  sessions?: number;
  cycleDays?: number;
  templateId?: string;
} | null {
  const norm = normalizeVietnamese(name);
  if (!norm) return null;

  if (mode === 'product') {
    const prod = products.find((p) => normalizeVietnamese(p.name) === norm);
    return prod && prod.price > 0 ? { price: prod.price, category: 'other' } : null;
  }

  const tpl = services.find((s) => normalizeVietnamese(s.name) === norm);
  if (!tpl) return null;

  if (mode === 'single_service') {
    const unitPrice =
      tpl.defaultPrice > 0
        ? tpl.defaultSessions > 1
          ? Math.round(tpl.defaultPrice / tpl.defaultSessions)
          : tpl.defaultPrice
        : 0;
    return {
      price: unitPrice,
      category: tpl.category,
      templateId: tpl.id,
    };
  }

  // package
  return {
    price: tpl.defaultPrice,
    category: tpl.category,
    sessions: tpl.defaultSessions,
    cycleDays: tpl.defaultCycleDays,
    templateId: tpl.id,
  };
}

export function validateInitialServiceDraft(
  draft: InitialServiceDraft,
  today: string
): string | null {
  if (!draft.serviceName.trim()) {
    return draft.mode === 'product'
      ? 'Vui lòng nhập tên sản phẩm / mỹ phẩm.'
      : draft.mode === 'package'
        ? 'Vui lòng nhập tên gói dịch vụ.'
        : 'Vui lòng nhập tên dịch vụ khách sử dụng.';
  }
  if (!Number.isInteger(draft.totalPrice) || draft.totalPrice < 1000) {
    return 'Giá tiền phải là số nguyên từ 1.000đ trở lên.';
  }
  if (!Number.isInteger(draft.paidAmount) || draft.paidAmount < 0) {
    return 'Số tiền khách đã trả không hợp lệ.';
  }
  if (draft.paidAmount > draft.totalPrice) {
    return 'Số tiền khách đã trả không được lớn hơn giá tiền.';
  }
  if (!draft.date) {
    return 'Vui lòng chọn ngày sử dụng dịch vụ.';
  }
  if (draft.date > today) {
    return 'Ngày sử dụng không được ở tương lai.';
  }
  if (draft.mode === 'package') {
    if (!Number.isInteger(draft.totalSessions) || draft.totalSessions < 1) {
      return 'Tổng số buổi của gói phải là số nguyên từ 1 trở lên.';
    }
    if (!Number.isInteger(draft.cycleDays) || draft.cycleDays < 1) {
      return 'Chu kỳ nhắc lịch phải là số nguyên từ 1 ngày trở lên.';
    }
  }
  const remainingDebt = Math.max(0, draft.totalPrice - draft.paidAmount);
  if (remainingDebt > 0 && draft.debtDueDate && draft.debtDueDate < draft.date) {
    return 'Hạn hẹn trả nợ phải từ ngày sử dụng trở đi.';
  }
  return null;
}

export interface BuiltInitialServiceAction {
  kind: 'quick_sale' | 'package_or_debt';
  remainingDebt: number;
  paidAmount: number;
  quickSale?: {
    type: 'single_service' | 'product';
    serviceCategory?: ServiceCategory;
    itemName: string;
    amount: number;
    method: 'cash' | 'transfer';
    paidAt: string;
    customerId: string;
    customerName: string;
    technicianName?: string;
    note?: string;
  };
  pkg?: CustomerPackage;
  initialPayment?: {
    amount: number;
    method: 'cash' | 'transfer';
    paidAt: string;
    note?: string;
  };
  initialSession?: {
    technicianName?: string;
    skinStatusNote?: string;
  };
}

export function buildInitialServiceAction(
  customer: { id: string; fullName: string },
  draft: InitialServiceDraft
): BuiltInitialServiceAction {
  const cleanName = draft.serviceName.trim();
  const safePrice = Math.max(0, Math.round(draft.totalPrice));
  const safePaid = Math.min(safePrice, Math.max(0, Math.round(draft.paidAmount)));
  const remainingDebt = Math.max(0, safePrice - safePaid);
  const cleanNotes = draft.notes.trim() || undefined;
  const cleanTech = draft.technicianName.trim() || undefined;

  // Gói liệu trình → luôn lưu CustomerPackage (có thể kèm phiếu thu & buổi #1)
  if (draft.mode === 'package') {
    const safeSessions = Math.max(1, Math.round(draft.totalSessions));
    const safeCycle = Math.max(1, Math.round(draft.cycleDays));
    const usedNow = draft.doFirstSessionNow ? 1 : 0;
    const isDoneImmediately = usedNow >= safeSessions;
    const computedNextDue = isDoneImmediately
      ? undefined
      : draft.doFirstSessionNow
        ? addDaysISO(draft.date, safeCycle)
        : draft.date;

    const pkg: CustomerPackage = {
      id: generateId('pkg'),
      customerId: customer.id,
      serviceName: cleanName,
      category: draft.category,
      cycleDays: safeCycle,
      totalSessions: safeSessions,
      usedSessions: usedNow,
      totalPrice: safePrice,
      paidAmount: safePaid,
      purchasedAt: draft.date,
      debtDueDate: remainingDebt > 0 && draft.debtDueDate ? draft.debtDueDate : undefined,
      nextDueDate: computedNextDue,
      status: isDoneImmediately ? 'completed' : 'active',
      notes: cleanNotes,
    };

    return {
      kind: 'package_or_debt',
      remainingDebt,
      paidAmount: safePaid,
      pkg,
      initialPayment:
        safePaid > 0
          ? {
              amount: safePaid,
              method: draft.method,
              paidAt: draft.date,
              note: cleanNotes || 'Thanh toán khi mở gói',
            }
          : undefined,
      initialSession: draft.doFirstSessionNow
        ? {
            technicianName: cleanTech,
            skinStatusNote: 'Thực hiện buổi #1 khi tạo hồ sơ khách mới.',
          }
        : undefined,
    };
  }

  // Dịch vụ lẻ hoặc Mỹ phẩm: thanh toán đủ → lưu Thu nhanh (QuickSale) để tính doanh thu & KTV
  if (remainingDebt === 0) {
    return {
      kind: 'quick_sale',
      remainingDebt: 0,
      paidAmount: safePaid,
      quickSale: {
        type: draft.mode,
        serviceCategory: draft.mode === 'single_service' ? draft.category : undefined,
        itemName: cleanName,
        amount: safePrice,
        method: draft.method,
        paidAt: draft.date,
        customerId: customer.id,
        customerName: customer.fullName,
        technicianName: cleanTech,
        note: cleanNotes,
      },
    };
  }

  // Dịch vụ lẻ hoặc Mỹ phẩm còn nợ → lưu khoản công nợ (kèm phiếu thu phần trả trước nếu > 0)
  const debtPkg: CustomerPackage = {
    id: generateId('debt'),
    customerId: customer.id,
    kind: 'debt',
    serviceName: cleanName,
    category: draft.mode === 'single_service' ? draft.category : 'other',
    cycleDays: 0,
    totalSessions: 1,
    usedSessions: 1,
    totalPrice: safePrice,
    paidAmount: safePaid,
    purchasedAt: draft.date,
    debtDueDate: draft.debtDueDate || undefined,
    status: 'completed',
    notes: cleanNotes,
  };

  return {
    kind: 'package_or_debt',
    remainingDebt,
    paidAmount: safePaid,
    pkg: debtPkg,
    initialPayment:
      safePaid > 0
        ? {
            amount: safePaid,
            method: draft.method,
            paidAt: draft.date,
            note: `Trả trước: ${cleanName}`,
          }
        : undefined,
  };
}
