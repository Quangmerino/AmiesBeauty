import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  onAuthStateChanged,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { increment } from 'firebase/firestore';
import type {
  AppSettings,
  Customer,
  CustomerPackage,
  CustomerPhoto,
  ExpenseRecord,
  ExportDataPayload,
  PaymentRecord,
  PaymentType,
  ServiceCategory,
  ServiceTemplate,
  SessionLog,
  SpaAppointment,
  SpaProduct,
} from '../types/models';
import { getFirebaseServices } from '../services/firebase/config';
import { getRepository, hasCloudConfig } from '../services/repository';
import type { WriteOp } from '../services/repository/types';
import { DEFAULT_SETTINGS } from '../services/repository/defaults';
import { addDaysISO, generateId, todayISO } from '../utils/format';

export interface CheckinInput {
  pkg: CustomerPackage;
  date: string;
  technicianName?: string;
  skinStatusNote: string;
  nextSuggestedDate?: string;
  photos?: { dataUrl: string; tag?: 'before' | 'after' | 'progress'; caption?: string }[];
}

export interface PaymentInput {
  pkg: CustomerPackage;
  amount: number;
  method: 'cash' | 'transfer';
  paidAt: string;
  note?: string;
}

export interface QuickSaleInput {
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

export type FinanceLoadScope = 'this_month' | 'last_month' | 'all';

interface AppContextValue {
  ready: boolean;
  hasCloud: boolean;
  isAuthenticated: boolean;
  userEmail?: string;
  /** Lỗi khi tải dữ liệu lúc khởi động (mất mạng / thiếu quyền) */
  loadError: string | null;
  retryLoad: () => Promise<void>;
  /** Ngày hôm nay (YYYY-MM-DD), tự cập nhật khi qua ngày / mở lại app */
  today: string;
  /** Tăng mỗi khi dữ liệu được nạp lại toàn bộ (VD: sau khi khôi phục JSON) */
  dataVersion: number;
  loginWithEmail: (email: string, password: string, remember?: boolean) => Promise<void>;
  logout: () => Promise<void>;

  settings: AppSettings;
  services: ServiceTemplate[];
  products: SpaProduct[];
  customers: Customer[];
  packages: CustomerPackage[];
  sessionLogs: SessionLog[];
  payments: PaymentRecord[];
  expenses: ExpenseRecord[];
  appointments: SpaAppointment[];
  financeLoading: boolean;

  loadFinanceHistory: (scope: FinanceLoadScope) => Promise<void>;
  loadCustomerHistory: (customerId: string) => Promise<void>;
  saveSettings: (settings: AppSettings | ((prev: AppSettings) => AppSettings)) => Promise<void>;
  saveService: (service: ServiceTemplate) => Promise<void>;
  deleteService: (id: string) => Promise<void>;
  saveProduct: (product: SpaProduct) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  cleanupPublicCatalog: (
    publishedServiceIds: string[],
    publishedProductIds: string[]
  ) => Promise<number>;
  saveCustomer: (customer: Customer) => Promise<void>;
  deleteCustomer: (id: string) => Promise<void>;
  listCustomerPhotos: (customerId: string) => Promise<CustomerPhoto[]>;
  saveCustomerPhoto: (customerId: string, photo: CustomerPhoto) => Promise<void>;
  deleteCustomerPhoto: (customerId: string, photoId: string) => Promise<void>;
  savePackage: (
    pkg: CustomerPackage,
    initialPayment?: Omit<PaymentInput, 'pkg'>,
    initialSession?: { technicianName?: string; skinStatusNote?: string }
  ) => Promise<void>;
  deletePackage: (id: string) => Promise<void>;
  /** Đánh dấu đã nhắc hôm nay; truyền snoozeUntil để tạm ẩn tới ngày đó (không đổi ngày hẹn thật) */
  markPackageReminded: (pkgId: string, snoozeUntil?: string) => Promise<void>;
  checkinSession: (input: CheckinInput) => Promise<{ pkg: CustomerPackage; log: SessionLog }>;
  /** Chỉ hoàn tác được buổi mới nhất của gói */
  undoSessionLog: (log: SessionLog) => Promise<void>;
  isLatestLogOfPackage: (log: SessionLog) => boolean;
  recordPayment: (input: PaymentInput) => Promise<CustomerPackage>;
  recordQuickSale: (input: QuickSaleInput) => Promise<PaymentRecord>;
  deletePayment: (payment: PaymentRecord) => Promise<void>;
  saveExpense: (expense: ExpenseRecord) => Promise<void>;
  deleteExpense: (id: string) => Promise<void>;
  saveAppointment: (appointment: SpaAppointment) => Promise<void>;
  deleteAppointment: (id: string) => Promise<void>;
  exportData: () => Promise<ExportDataPayload>;
  importData: (payload: ExportDataPayload) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

function monthStartISO(offsetMonths = 0): string {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() + offsetMonths);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}-01`;
}

function mergeById<T extends { id: string }>(
  prev: T[],
  incoming: T[],
  deleted: Set<string>
): T[] {
  const map = new Map<string, T>();
  for (const item of prev) map.set(item.id, item);
  for (const item of incoming) {
    if (!deleted.has(item.id)) map.set(item.id, item);
  }
  return Array.from(map.values());
}

function sortCustomers(list: Customer[]): Customer[] {
  return [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function sortLogs(list: SessionLog[]): SessionLog[] {
  return [...list].sort((a, b) => {
    const cmp = b.date.localeCompare(a.date);
    return cmp !== 0 ? cmp : b.createdAt.localeCompare(a.createdAt);
  });
}

function sortPayments(list: PaymentRecord[]): PaymentRecord[] {
  return [...list].sort((a, b) => b.paidAt.localeCompare(a.paidAt));
}

function sortExpenses(list: ExpenseRecord[]): ExpenseRecord[] {
  return [...list].sort((a, b) => b.date.localeCompare(a.date));
}

function sortAppointments(list: SpaAppointment[]): SpaAppointment[] {
  return [...list].sort((a, b) =>
    `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`)
  );
}

function sortByPriority<T extends { displayPriority?: number }>(list: T[]): T[] {
  return [...list].sort((a, b) => (b.displayPriority || 0) - (a.displayPriority || 0));
}

const SCOPE_RANK: Record<FinanceLoadScope | 'none', number> = {
  none: 0,
  this_month: 1,
  last_month: 2,
  all: 3,
};

function describeError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  if (code.includes('permission-denied')) {
    return 'Tài khoản này không có quyền truy cập dữ liệu Spa. Hãy đăng nhập bằng email quản trị.';
  }
  if (code.includes('unavailable') || code.includes('network')) {
    return 'Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.';
  }
  return err instanceof Error ? err.message : 'Không tải được dữ liệu. Vui lòng thử lại.';
}

export function AppProvider({ children }: { children: ReactNode }) {
  const hasCloud = hasCloudConfig();
  const repo = useMemo(() => getRepository(), []);
  const [ready, setReady] = useState(false);
  const [userEmail, setUserEmail] = useState<string | undefined>(undefined);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [today, setToday] = useState<string>(todayISO());
  const [dataVersion, setDataVersion] = useState(0);

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [services, setServices] = useState<ServiceTemplate[]>([]);
  const [products, setProducts] = useState<SpaProduct[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [packages, setPackages] = useState<CustomerPackage[]>([]);
  const [sessionLogs, setSessionLogs] = useState<SessionLog[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [appointments, setAppointments] = useState<SpaAppointment[]>([]);
  const [financeLoading, setFinanceLoading] = useState(false);

  const loadedFinanceScopeRef = useRef<FinanceLoadScope | 'none'>('none');
  const financeInFlightRef = useRef<Promise<void> | null>(null);
  const loadedCustomersRef = useRef<Set<string>>(new Set());
  const deletedIdsRef = useRef<Set<string>>(new Set());

  // Refs luôn trỏ tới state mới nhất để tránh closure cũ khi thao tác liên tiếp
  const settingsRef = useRef(settings);
  const packagesRef = useRef(packages);
  const customersRef = useRef(customers);
  const sessionLogsRef = useRef(sessionLogs);
  settingsRef.current = settings;
  packagesRef.current = packages;
  customersRef.current = customers;
  sessionLogsRef.current = sessionLogs;

  // Cập nhật "hôm nay" khi app được mở lại hoặc qua nửa đêm
  useEffect(() => {
    const refresh = () => setToday((prev) => (prev === todayISO() ? prev : todayISO()));
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  const resetState = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
    setServices([]);
    setProducts([]);
    setCustomers([]);
    setPackages([]);
    setSessionLogs([]);
    setPayments([]);
    setExpenses([]);
    setAppointments([]);
    loadedFinanceScopeRef.current = 'none';
    financeInFlightRef.current = null;
    loadedCustomersRef.current.clear();
    deletedIdsRef.current.clear();
  }, []);

  const loadCore = useCallback(async () => {
    const thisMonthStart = monthStartISO(0);
    const [
      nextSettings,
      nextServices,
      nextProducts,
      nextCustomers,
      nextPackages,
      nextAppointments,
      monthPayments,
    ] = await Promise.all([
      repo.getSettings(),
      repo.listServices(),
      repo.listProducts().catch(() => [] as SpaProduct[]),
      repo.listCustomers(),
      repo.listPackages(),
      repo.listAppointments().catch(() => [] as SpaAppointment[]),
      repo.listPayments({ sinceDate: thisMonthStart }),
    ]);

    setSettings(nextSettings);
    setServices(nextServices);
    setProducts(nextProducts);
    setCustomers(nextCustomers);
    setPackages(nextPackages);
    setAppointments(nextAppointments);
    setPayments(sortPayments(monthPayments));
    setSessionLogs([]);
    setExpenses([]);
    loadedFinanceScopeRef.current = 'none';
    financeInFlightRef.current = null;
    loadedCustomersRef.current.clear();
    deletedIdsRef.current.clear();
    setDataVersion((v) => v + 1);
  }, [repo]);

  const runInitialLoad = useCallback(async () => {
    setLoadError(null);
    try {
      await repo.init();
      await loadCore();
    } catch (err) {
      setLoadError(describeError(err));
    }
  }, [repo, loadCore]);

  const loadFinanceHistory = useCallback(
    async (scope: FinanceLoadScope) => {
      if (SCOPE_RANK[loadedFinanceScopeRef.current] >= SCOPE_RANK[scope]) return;
      if (financeInFlightRef.current) {
        await financeInFlightRef.current;
        if (SCOPE_RANK[loadedFinanceScopeRef.current] >= SCOPE_RANK[scope]) return;
      }
      const task = (async () => {
        setFinanceLoading(true);
        try {
          const sinceDate =
            scope === 'this_month'
              ? monthStartISO(0)
              : scope === 'last_month'
                ? monthStartISO(-1)
                : undefined;

          const [nextPayments, nextExpenses, nextLogs] = await Promise.all([
            repo.listPayments(sinceDate ? { sinceDate } : undefined),
            repo.listExpenses(sinceDate),
            repo.listSessionLogs(sinceDate ? { sinceDate } : undefined),
          ]);

          const deleted = deletedIdsRef.current;
          setPayments((prev) => sortPayments(mergeById(prev, nextPayments, deleted)));
          setExpenses((prev) => sortExpenses(mergeById(prev, nextExpenses, deleted)));
          setSessionLogs((prev) => sortLogs(mergeById(prev, nextLogs, deleted)));
          loadedFinanceScopeRef.current = scope;
        } finally {
          setFinanceLoading(false);
          financeInFlightRef.current = null;
        }
      })();
      financeInFlightRef.current = task;
      await task;
    },
    [repo]
  );

  const loadCustomerHistory = useCallback(
    async (customerId: string) => {
      if (
        loadedFinanceScopeRef.current === 'all' ||
        loadedCustomersRef.current.has(customerId)
      ) {
        return;
      }
      loadedCustomersRef.current.add(customerId);
      try {
        const [custLogs, custPays] = await Promise.all([
          repo.listSessionLogs({ customerId }),
          repo.listPayments({ customerId }),
        ]);
        const deleted = deletedIdsRef.current;
        setSessionLogs((prev) => sortLogs(mergeById(prev, custLogs, deleted)));
        setPayments((prev) => sortPayments(mergeById(prev, custPays, deleted)));
      } catch (err) {
        loadedCustomersRef.current.delete(customerId);
        throw err;
      }
    },
    [repo]
  );

  useEffect(() => {
    let active = true;
    if (!hasCloud) {
      setReady(true);
      return;
    }

    const { auth } = getFirebaseServices();
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      if (user) {
        setUserEmail(user.email || undefined);
        setIsAuthenticated(true);
        await runInitialLoad();
        if (active) setReady(true);
      } else {
        resetState();
        setLoadError(null);
        setUserEmail(undefined);
        setIsAuthenticated(false);
        setReady(true);
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [hasCloud, runInitialLoad, resetState]);

  const loginWithEmail = useCallback(
    async (email: string, password: string, remember = true) => {
      const { auth } = getFirebaseServices();
      await setPersistence(
        auth,
        remember ? browserLocalPersistence : browserSessionPersistence
      );
      const cleanEmail = email.trim();
      await signInWithEmailAndPassword(auth, cleanEmail, password);
      if (remember) {
        localStorage.setItem('amies_last_email', cleanEmail);
      }
    },
    []
  );

  const logout = useCallback(async () => {
    if (hasCloud) {
      const { auth } = getFirebaseServices();
      await signOut(auth);
    }
    resetState();
    setIsAuthenticated(false);
  }, [hasCloud, resetState]);

  /** Chỉ cập nhật đúng 1 trường lastVisitDate, không ghi đè các trường khác */
  const touchCustomerLastVisit = useCallback(
    async (customerId: string, visitDate: string) => {
      const cust = customersRef.current.find((c) => c.id === customerId);
      if (!cust) return;
      if (cust.lastVisitDate && cust.lastVisitDate >= visitDate) return;
      await repo.patchCustomer(customerId, { lastVisitDate: visitDate });
      setCustomers((prev) =>
        prev.map((c) => (c.id === customerId ? { ...c, lastVisitDate: visitDate } : c))
      );
    },
    [repo]
  );

  const saveSettings = useCallback(
    async (nextOrUpdater: AppSettings | ((prev: AppSettings) => AppSettings)) => {
      const next =
        typeof nextOrUpdater === 'function' ? nextOrUpdater(settingsRef.current) : nextOrUpdater;
      await repo.saveSettings(next);
      settingsRef.current = next;
      setSettings(next);
    },
    [repo]
  );

  const saveService = useCallback(
    async (service: ServiceTemplate) => {
      await repo.saveService(service);
      setServices((prev) =>
        sortByPriority([...prev.filter((s) => s.id !== service.id), service])
      );
    },
    [repo]
  );

  const deleteService = useCallback(
    async (id: string) => {
      await repo.deleteService(id);
      setServices((prev) => prev.filter((s) => s.id !== id));
    },
    [repo]
  );

  const saveProduct = useCallback(
    async (product: SpaProduct) => {
      await repo.saveProduct(product);
      setProducts((prev) =>
        sortByPriority([...prev.filter((p) => p.id !== product.id), product])
      );
    },
    [repo]
  );

  const deleteProduct = useCallback(
    async (id: string) => {
      await repo.deleteProduct(id);
      setProducts((prev) => prev.filter((p) => p.id !== id));
    },
    [repo]
  );

  const saveCustomer = useCallback(
    async (customer: Customer) => {
      // Giữ lại các trường hệ thống (VD: lastVisitDate) nếu form không truyền vào
      const existing = customersRef.current.find((c) => c.id === customer.id);
      const merged: Customer = existing
        ? { ...existing, ...customer, lastVisitDate: customer.lastVisitDate ?? existing.lastVisitDate }
        : customer;
      await repo.saveCustomer(merged);
      const { skinPhotos: _photos, ...light } = merged;
      const nextCustomers = sortCustomers([
        ...customersRef.current.filter((c) => c.id !== customer.id),
        light,
      ]);
      customersRef.current = nextCustomers;
      setCustomers(nextCustomers);
    },
    [repo]
  );

  const deleteCustomer = useCallback(
    async (id: string) => {
      await repo.deleteCustomer(id);
      setCustomers((prev) => prev.filter((c) => c.id !== id));
      setPackages((prev) => prev.filter((p) => p.customerId !== id));
      setSessionLogs((prev) => prev.filter((l) => l.customerId !== id));
      setPayments((prev) =>
        prev.map((p) => (p.customerId === id ? { ...p, orphaned: true } : p))
      );
      setAppointments((prev) =>
        prev.map((a) =>
          a.customerId === id ? { ...a, customerId: undefined, packageId: undefined } : a
        )
      );
    },
    [repo]
  );

  const listCustomerPhotos = useCallback(
    (customerId: string) => repo.listCustomerPhotos(customerId),
    [repo]
  );

  const saveCustomerPhoto = useCallback(
    (customerId: string, photo: CustomerPhoto) =>
      repo.saveCustomerPhoto(customerId, photo),
    [repo]
  );

  const deleteCustomerPhoto = useCallback(
    (customerId: string, photoId: string) =>
      repo.deleteCustomerPhoto(customerId, photoId),
    [repo]
  );

  const savePackage = useCallback(
    async (
      pkg: CustomerPackage,
      initialPayment?: Omit<PaymentInput, 'pkg'>,
      initialSession?: { technicianName?: string; skinStatusNote?: string }
    ) => {
      const ops: WriteOp[] = [{ type: 'set', path: ['packages', pkg.id], data: pkg }];
      let createdPayment: PaymentRecord | null = null;
      let createdLog: SessionLog | null = null;

      if (initialPayment && initialPayment.amount > 0) {
        const customer = customersRef.current.find((c) => c.id === pkg.customerId);
        createdPayment = {
          id: generateId('pay'),
          packageId: pkg.id,
          customerId: pkg.customerId,
          customerName: customer?.fullName,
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
        const matchedTech = techName
          ? (settings.technicians || []).find((t) => t.name.trim() === techName)
          : undefined;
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

      // Tất cả cùng thành công hoặc cùng thất bại → không còn gói "mồ côi" khi lỗi giữa chừng
      await repo.writeAll(ops);
      if (createdLog || createdPayment) {
        await touchCustomerLastVisit(pkg.customerId, pkg.purchasedAt).catch(() => undefined);
      }

      setPackages((prev) => {
        const exists = prev.some((p) => p.id === pkg.id);
        return exists ? prev.map((p) => (p.id === pkg.id ? pkg : p)) : [pkg, ...prev];
      });
      if (createdPayment) {
        const created = createdPayment;
        setPayments((prev) => sortPayments([created, ...prev]));
      }
      if (createdLog) {
        const created = createdLog;
        setSessionLogs((prev) => sortLogs([created, ...prev]));
      }
    },
    [repo, touchCustomerLastVisit, settings.technicians]
  );

  const deletePackage = useCallback(
    async (id: string) => {
      await repo.deletePackage(id);
      setPackages((prev) => prev.filter((p) => p.id !== id));
      setSessionLogs((prev) => prev.filter((l) => l.packageId !== id));
      setPayments((prev) =>
        prev.map((p) => (p.packageId === id ? { ...p, orphaned: true } : p))
      );
    },
    [repo]
  );

  const markPackageReminded = useCallback(
    async (pkgId: string, snoozeUntil?: string) => {
      const target = packagesRef.current.find((p) => p.id === pkgId);
      if (!target) return;
      const fields: Partial<CustomerPackage> = { lastRemindedAt: todayISO() };
      if (snoozeUntil) fields.snoozedUntil = snoozeUntil;
      await repo.writeAll([
        { type: 'update', path: ['packages', pkgId], data: fields as Record<string, unknown> },
      ]);
      setPackages((prev) => prev.map((p) => (p.id === pkgId ? { ...p, ...fields } : p)));
    },
    [repo]
  );

  const checkinSession = useCallback(
    async (input: CheckinInput): Promise<{ pkg: CustomerPackage; log: SessionLog }> => {
      const current = packagesRef.current.find((p) => p.id === input.pkg.id) || input.pkg;
      if (current.usedSessions >= current.totalSessions) {
        throw new Error('Gói này đã dùng hết số buổi.');
      }
      const nextUsed = current.usedSessions + 1;
      const isDone = nextUsed >= current.totalSessions;
      const computedNextDate = isDone
        ? undefined
        : input.nextSuggestedDate || addDaysISO(input.date, current.cycleDays);

      const updatedPkg: CustomerPackage = {
        ...current,
        usedSessions: nextUsed,
        nextDueDate: computedNextDate,
        lastRemindedAt: undefined,
        snoozedUntil: undefined,
        status: isDone ? 'completed' : current.status === 'paused' ? 'active' : current.status,
      };

      const techName = input.technicianName?.trim() || undefined;
      const matchedTech = techName
        ? (settings.technicians || []).find((t) => t.name.trim() === techName)
        : undefined;
      const log: SessionLog = {
        id: generateId('log'),
        packageId: current.id,
        customerId: current.customerId,
        sessionNumber: nextUsed,
        date: input.date,
        technicianId: matchedTech?.id,
        technicianName: techName,
        skinStatusNote: input.skinStatusNote.trim(),
        nextSuggestedDate: computedNextDate,
        createdAt: new Date().toISOString(),
      };

      const ops: WriteOp[] = [
        {
          type: 'update',
          path: ['packages', current.id],
          data: {
            usedSessions: increment(1),
            nextDueDate: computedNextDate ?? null,
            lastRemindedAt: null,
            snoozedUntil: null,
            status: updatedPkg.status,
          },
        },
        { type: 'set', path: ['sessionLogs', log.id], data: log },
      ];

      for (const p of input.photos || []) {
        const photo: CustomerPhoto = {
          id: generateId('photo'),
          dataUrl: p.dataUrl,
          takenAt: input.date,
          sessionLogId: log.id,
          tag: p.tag || 'progress',
          caption: p.caption || `Buổi #${nextUsed} - ${current.serviceName}`,
        };
        ops.push({
          type: 'set',
          path: ['customers', current.customerId, 'photos', photo.id],
          data: photo,
        });
      }

      await repo.writeAll(ops);
      await touchCustomerLastVisit(current.customerId, input.date).catch(() => undefined);
      setPackages((prev) => prev.map((p) => (p.id === updatedPkg.id ? updatedPkg : p)));
      setSessionLogs((prev) => sortLogs([log, ...prev]));
      return { pkg: updatedPkg, log };
    },
    [repo, touchCustomerLastVisit, settings.technicians]
  );

  const isLatestLogOfPackage = useCallback((log: SessionLog) => {
    const sameLogs = sessionLogsRef.current.filter((l) => l.packageId === log.packageId);
    return !sameLogs.some(
      (l) =>
        l.id !== log.id &&
        (l.sessionNumber > log.sessionNumber ||
          (l.sessionNumber === log.sessionNumber && l.createdAt > log.createdAt))
    );
  }, []);

  const undoSessionLog = useCallback(
    async (log: SessionLog) => {
      // Lấy danh sách buổi trực tiếp từ máy chủ để tính đúng (không phụ thuộc dữ liệu đã tải)
      const serverLogs = await repo.countSessionLogs(log.packageId);
      const isLatest = !serverLogs.some(
        (l) =>
          l.id !== log.id &&
          (l.sessionNumber > log.sessionNumber ||
            (l.sessionNumber === log.sessionNumber && l.createdAt > log.createdAt))
      );
      if (!isLatest) {
        throw new Error('Chỉ hoàn tác được buổi mới nhất của gói này.');
      }

      const remainingLogs = serverLogs
        .filter((l) => l.id !== log.id)
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

      const photos = await repo.listCustomerPhotos(log.customerId).catch(() => []);
      const linkedPhotos = photos.filter((p) => p.sessionLogId === log.id);

      const ops: WriteOp[] = [
        { type: 'delete', path: ['sessionLogs', log.id] },
        ...linkedPhotos.map(
          (p): WriteOp => ({
            type: 'delete',
            path: ['customers', log.customerId, 'photos', p.id],
          })
        ),
      ];

      const targetPkg = packagesRef.current.find((p) => p.id === log.packageId);
      let updatedPkg: CustomerPackage | null = null;
      if (targetPkg) {
        const nextUsed = remainingLogs.length;
        const latestLog = remainingLogs[0];
        const isDone = nextUsed >= targetPkg.totalSessions;
        const nextDueDate = isDone
          ? undefined
          : latestLog?.nextSuggestedDate ||
            (latestLog ? addDaysISO(latestLog.date, targetPkg.cycleDays) : todayISO());
        updatedPkg = {
          ...targetPkg,
          usedSessions: nextUsed,
          status: targetPkg.status === 'paused' ? 'paused' : isDone ? 'completed' : 'active',
          nextDueDate,
        };
        ops.push({
          type: 'update',
          path: ['packages', targetPkg.id],
          data: {
            usedSessions: nextUsed,
            status: updatedPkg.status,
            nextDueDate: nextDueDate ?? null,
          },
        });
      }

      await repo.writeAll(ops);
      deletedIdsRef.current.add(log.id);
      if (updatedPkg) {
        const next = updatedPkg;
        setPackages((prev) => prev.map((p) => (p.id === next.id ? next : p)));
      }
      setSessionLogs((prev) => prev.filter((l) => l.id !== log.id));
    },
    [repo]
  );

  const recordPayment = useCallback(
    async (input: PaymentInput): Promise<CustomerPackage> => {
      const current = packagesRef.current.find((p) => p.id === input.pkg.id) || input.pkg;
      const debt = Math.max(0, current.totalPrice - current.paidAmount);
      const amount = Math.round(Number(input.amount) || 0);
      if (amount <= 0) throw new Error('Số tiền thu phải lớn hơn 0.');
      if (debt <= 0) throw new Error('Gói này đã thanh toán đủ.');
      // Phiếu thu chỉ ghi đúng phần thực nhận (không vượt quá số nợ)
      const actual = Math.min(amount, debt);

      const updatedPkg: CustomerPackage = {
        ...current,
        paidAmount: current.paidAmount + actual,
      };
      const customer = customersRef.current.find((c) => c.id === current.customerId);
      const record: PaymentRecord = {
        id: generateId('pay'),
        packageId: current.id,
        customerId: current.customerId,
        customerName: customer?.fullName,
        type: 'package',
        itemName: current.serviceName,
        amount: actual,
        method: input.method,
        paidAt: input.paidAt,
        note: input.note?.trim() || undefined,
      };

      await repo.writeAll([
        {
          type: 'update',
          path: ['packages', current.id],
          data: { paidAmount: increment(actual) },
        },
        { type: 'set', path: ['payments', record.id], data: record },
      ]);
      setPackages((prev) => prev.map((p) => (p.id === updatedPkg.id ? updatedPkg : p)));
      setPayments((prev) => sortPayments([record, ...prev]));
      return updatedPkg;
    },
    [repo]
  );

  const recordQuickSale = useCallback(
    async (input: QuickSaleInput): Promise<PaymentRecord> => {
      const amount = Math.round(Number(input.amount) || 0);
      if (amount <= 0) throw new Error('Số tiền phải lớn hơn 0.');
      const techName = input.technicianName?.trim() || undefined;
      const matchedTech = techName
        ? (settings.technicians || []).find((t) => t.name.trim() === techName)
        : undefined;
      const record: PaymentRecord = {
        id: generateId('pay'),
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
      await repo.savePayment(record);
      if (input.customerId) {
        await touchCustomerLastVisit(input.customerId, input.paidAt).catch(() => undefined);
      }
      setPayments((prev) => sortPayments([record, ...prev]));
      return record;
    },
    [repo, touchCustomerLastVisit, settings.technicians]
  );

  const deletePayment = useCallback(
    async (payment: PaymentRecord) => {
      const ops: WriteOp[] = [{ type: 'delete', path: ['payments', payment.id] }];
      const targetPkg =
        payment.packageId && !payment.orphaned
          ? packagesRef.current.find((p) => p.id === payment.packageId)
          : undefined;
      let updatedPkg: CustomerPackage | null = null;
      if (targetPkg) {
        updatedPkg = {
          ...targetPkg,
          paidAmount: Math.max(0, targetPkg.paidAmount - payment.amount),
        };
        ops.push({
          type: 'update',
          path: ['packages', targetPkg.id],
          data: { paidAmount: updatedPkg.paidAmount },
        });
      }
      // Xóa phiếu + cập nhật công nợ trong cùng 1 lần ghi
      await repo.writeAll(ops);
      deletedIdsRef.current.add(payment.id);
      if (updatedPkg) {
        const next = updatedPkg;
        setPackages((prev) => prev.map((p) => (p.id === next.id ? next : p)));
      }
      setPayments((prev) => prev.filter((p) => p.id !== payment.id));
    },
    [repo]
  );

  const saveExpense = useCallback(
    async (expense: ExpenseRecord) => {
      const amount = Math.round(Number(expense.amount) || 0);
      if (amount <= 0) throw new Error('Số tiền chi phải lớn hơn 0.');
      const clean = { ...expense, amount };
      await repo.saveExpense(clean);
      setExpenses((prev) => sortExpenses([...prev.filter((e) => e.id !== clean.id), clean]));
    },
    [repo]
  );

  const deleteExpense = useCallback(
    async (id: string) => {
      await repo.deleteExpense(id);
      deletedIdsRef.current.add(id);
      setExpenses((prev) => prev.filter((e) => e.id !== id));
    },
    [repo]
  );

  const saveAppointment = useCallback(
    async (value: SpaAppointment) => {
      await repo.saveAppointment(value);
      setAppointments((prev) =>
        sortAppointments([...prev.filter((a) => a.id !== value.id), value])
      );
    },
    [repo]
  );

  const deleteAppointment = useCallback(
    async (id: string) => {
      await repo.deleteAppointment(id);
      setAppointments((prev) => prev.filter((a) => a.id !== id));
    },
    [repo]
  );

  const exportData = useCallback(() => repo.exportAll(), [repo]);

  const cleanupPublicCatalog = useCallback(
    (publishedServiceIds: string[], publishedProductIds: string[]) =>
      repo.cleanupPublicCatalog(publishedServiceIds, publishedProductIds),
    [repo]
  );

  const importData = useCallback(
    async (payload: ExportDataPayload) => {
      await repo.importAll(payload);
      // Đồng bộ lại danh mục công khai theo trạng thái "Hiện web" trong file khôi phục và dọn mục thừa
      const svcs = payload.services ?? [];
      const prods = payload.products ?? [];
      for (const s of svcs) await repo.saveService(s);
      for (const p of prods) await repo.saveProduct(p);
      await repo.cleanupPublicCatalog(
        svcs.filter((s) => s.isPublished).map((s) => s.id),
        prods.filter((p) => p.isPublished).map((p) => p.id)
      );
      await loadCore();
    },
    [repo, loadCore]
  );

  return (
    <AppContext.Provider
      value={{
        ready,
        hasCloud,
        isAuthenticated,
        userEmail,
        loadError,
        retryLoad: runInitialLoad,
        today,
        dataVersion,
        loginWithEmail,
        logout,
        settings,
        services,
        products,
        customers,
        packages,
        sessionLogs,
        payments,
        expenses,
        appointments,
        financeLoading,
        loadFinanceHistory,
        loadCustomerHistory,
        saveSettings,
        saveService,
        deleteService,
        saveProduct,
        deleteProduct,
        cleanupPublicCatalog,
        saveCustomer,
        deleteCustomer,
        listCustomerPhotos,
        saveCustomerPhoto,
        deleteCustomerPhoto,
        savePackage,
        deletePackage,
        markPackageReminded,
        checkinSession,
        undoSessionLog,
        isLatestLogOfPackage,
        recordPayment,
        recordQuickSale,
        deletePayment,
        saveExpense,
        deleteExpense,
        saveAppointment,
        deleteAppointment,
        exportData,
        importData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
