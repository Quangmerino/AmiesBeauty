import { loadHistoryOnce } from '../utils/financeQueue';
import { technicianIndex } from '../utils/commission';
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
import type {
  AppSettings,
  Customer,
  CustomerPackage,
  CustomerPhoto,
  ExpenseRecord,
  ExportDataPayload,
  PaymentRecord,
  ServiceTemplate,
  SessionLog,
  SpaAppointment,
  SpaProduct,
} from '../types/models';
import { getFirebaseServices } from '../services/firebase/config';
import { getRepository, hasCloudConfig } from '../services/repository';
import { customerWrites, packageWrites, profileChanges, quickSaleRecord, type QuickSaleInput } from '../utils/customerWrites';
import type { BuiltInitialServiceAction } from '../utils/initialService';
import { DEFAULT_SETTINGS } from '../services/repository/defaults';
import { addDaysISO, generateId, todayISO } from '../utils/format';

export interface CheckinInput {
  appointment?: SpaAppointment;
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

export type { QuickSaleInput } from '../utils/customerWrites';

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
  syncPublicCatalog: () => Promise<number>;
  editCustomer: (initial: Customer, next: Customer) => Promise<void>;
  saveCustomer: (customer: Customer, action?: BuiltInitialServiceAction) => Promise<void>;
  deleteCustomer: (id: string) => Promise<void>;
  listCustomerPhotos: (customerId: string) => Promise<CustomerPhoto[]>;
  updatePhotoDetails: (customerId: string, photoId: string, fields: Pick<CustomerPhoto, 'caption' | 'tag'>) => Promise<void>;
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
  checkinSession: (input: CheckinInput) => Promise<{ pkg: CustomerPackage; log: SessionLog; photos: CustomerPhoto[] }>;
  /** Chỉ hoàn tác được buổi mới nhất của gói */
  undoSessionLog: (log: SessionLog) => Promise<void>;
  isLatestLogOfPackage: (log: SessionLog) => boolean;
  recordPayment: (input: PaymentInput) => Promise<CustomerPackage>;
  recordQuickSale: (input: QuickSaleInput) => Promise<PaymentRecord>;
  deletePayment: (payment: PaymentRecord) => Promise<void>;
  saveExpense: (expense: ExpenseRecord) => Promise<void>;
  deleteExpense: (id: string) => Promise<void>;
  saveAppointment: (appointment: SpaAppointment, previous?: SpaAppointment) => Promise<void>;
  deleteAppointment: (appointment: SpaAppointment) => Promise<void>;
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
  if (code.includes('resource-exhausted')) return 'Firebase báo hết tài nguyên. Kiểm tra Firestore Usage trước khi thử lại.';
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

  const corePaymentsFrom = useRef('');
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

  const loadCore = useCallback(async (initialSettings?: AppSettings) => {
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
      initialSettings ?? repo.getSettings(),
      repo.listServices(),
      repo.listProducts(),
      repo.listCustomers(),
      repo.listPackages(),
      repo.listAppointments(),
      repo.listPayments({ sinceDate: thisMonthStart }),
    ]);

    setSettings(nextSettings);
    setServices(nextServices);
    setProducts(nextProducts);
    setCustomers(nextCustomers);
    setPackages(nextPackages);
    setAppointments(nextAppointments);
    corePaymentsFrom.current = thisMonthStart;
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
      await loadCore(await repo.init());
    } catch (err) {
      setLoadError(describeError(err));
    }
  }, [repo, loadCore]);

  const loadFinanceHistory = useCallback(
    async (scope: FinanceLoadScope) => {
      return loadHistoryOnce(financeInFlightRef, () =>
        SCOPE_RANK[loadedFinanceScopeRef.current] >= SCOPE_RANK[scope], async () => {
        setFinanceLoading(true);
        try {
          const sinceDate =
            scope === 'this_month'
              ? monthStartISO(0)
              : scope === 'last_month'
                ? monthStartISO(-1)
                : undefined;

          const [nextPayments, nextExpenses, nextLogs] = await Promise.all([
            sinceDate && sinceDate === corePaymentsFrom.current
              ? [] : repo.listPayments(sinceDate ? { sinceDate } : undefined),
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
        }
      });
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

  const editCustomer = useCallback(async (initial: Customer, next: Customer) => {
    const changes = profileChanges(initial, next);
    if (!Object.keys(changes).length) return;
    await repo.patchCustomer(initial.id, changes);
    setCustomers(prev => sortCustomers(prev.map(c => c.id === initial.id ? { ...c, ...changes } : c)));
  }, [repo]);

  const saveCustomer = useCallback(
    async (customer: Customer, action?: BuiltInitialServiceAction) => {
      // Giữ lại các trường hệ thống (VD: lastVisitDate) nếu form không truyền vào
      const existing = customersRef.current.find((c) => c.id === customer.id);
      const merged: Customer = existing
        ? { ...existing, ...customer, lastVisitDate: customer.lastVisitDate ?? existing.lastVisitDate }
        : customer;
      const { ops, light, createdPayment, createdLog } = customerWrites(merged, action, settingsRef.current.technicians);
      // Hình ảnh và giao dịch đầu tiên cùng thành công hoặc cùng thất bại.
      await repo.writeAll(ops);
      const pkg = action?.pkg;
      if (pkg) setPackages(prev => [pkg, ...prev]);
      if (createdPayment) setPayments(prev => sortPayments([createdPayment, ...prev]));
      if (createdLog) setSessionLogs(prev => sortLogs([createdLog, ...prev]));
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
      const detached = await repo.deleteCustomer(id);
      setCustomers((prev) => prev.filter((c) => c.id !== id));
      setPackages((prev) => prev.filter((p) => p.customerId !== id));
      setSessionLogs((prev) => prev.filter((l) => l.customerId !== id));
      setPayments((prev) =>
        prev.map((p) => (p.customerId === id ? { ...p, orphaned: true } : p))
      );
      setAppointments((prev) =>
        prev.map((a) =>
          a.customerId === id || detached.has(a.id) ? { ...a, customerId: undefined, packageId: undefined, checkinLogId: undefined } : a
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

  const syncVisit = useCallback((id: string, date?: string) => {
    if (!date) return;
    setCustomers(prev => prev.map(c =>
      c.id === id && (!c.lastVisitDate || c.lastVisitDate < date) ? { ...c, lastVisitDate: date } : c
    ));
  }, []);

  const savePackage = useCallback(
    async (
      pkg: CustomerPackage,
      initialPayment?: Omit<PaymentInput, 'pkg'>,
      initialSession?: { technicianName?: string; skinStatusNote?: string }
    ) => {
      const customer = customersRef.current.find(c => c.id === pkg.customerId);
      const { ops, createdPayment, createdLog } = packageWrites(
        pkg, customer?.fullName, settings.technicians, initialPayment, initialSession
      );
      if (packagesRef.current.some(p => p.id === pkg.id)) {
        await repo.savePackage(pkg);
      } else {
        const visit = await repo.writeForCustomer(
          pkg.customerId, ops, createdLog || createdPayment ? pkg.purchasedAt : undefined
        );
        syncVisit(pkg.customerId, visit);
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
    [repo, syncVisit, settings.technicians]
  );

  const deletePackage = useCallback(
    async (id: string) => {
      const detached = await repo.deletePackage(id);
      setAppointments(prev => prev.map(a => a.packageId === id || detached.has(a.id)
        ? { ...a, packageId: undefined, checkinLogId: undefined } : a));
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
    async (input: CheckinInput): Promise<{ pkg: CustomerPackage; log: SessionLog; photos: CustomerPhoto[] }> => {
      const current = input.pkg;
      if (current.usedSessions >= current.totalSessions) {
        throw new Error('Gói này đã dùng hết số buổi.');
      }
      const nextUsed = current.usedSessions + 1;
      const isDone = nextUsed >= current.totalSessions;
      const computedNextDate = isDone
        ? undefined
        : input.nextSuggestedDate || addDaysISO(input.date, current.cycleDays);

      const techName = input.technicianName?.trim() || undefined;
      const matchedTech = techName ? technicianIndex(settings.technicians).get(techName.toLowerCase()) : undefined;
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

      const photos: CustomerPhoto[] = [];
      for (const p of input.photos || []) {
        const photo: CustomerPhoto = {
          id: generateId('photo'),
          dataUrl: p.dataUrl,
          takenAt: input.date,
          sessionLogId: log.id,
          tag: p.tag || 'progress',
          caption: p.caption || `Buổi #${nextUsed} - ${current.serviceName}`,
        };
        photos.push(photo);
      }

      const { pkg: updatedPkg, linked, lastVisit } = await repo.checkin(current, log, photos, input.appointment);
      if (linked) {
        setAppointments(prev => sortAppointments(prev.map(a => a.id === linked.id ? linked : a)));
      }
      syncVisit(current.customerId, lastVisit);
      setPackages((prev) => prev.map((p) => (p.id === updatedPkg.id ? updatedPkg : p)));
      setSessionLogs((prev) => sortLogs([log, ...prev]));
      return { pkg: updatedPkg, log, photos };
    },
    [repo, syncVisit, settings.technicians]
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
      const { pkg, unlinked } = await repo.undoCheckin(log);
      deletedIdsRef.current.add(log.id);
      setPackages(prev => prev.map(p => p.id === pkg.id ? pkg : p));
      if (unlinked.length) {
        setAppointments(prev => prev.map(a => unlinked.find(item => item.id === a.id) ?? a));
      }
      setSessionLogs((prev) => prev.filter((l) => l.id !== log.id));
    },
    [repo]
  );

  const recordPayment = useCallback(
    async (input: PaymentInput): Promise<CustomerPackage> => {
      // So sánh với số dư mà người dùng vừa xác nhận trên màn hình.
      const current = input.pkg;
      const customer = customersRef.current.find((c) => c.id === current.customerId);
      const record: PaymentRecord = {
        id: generateId('pay'),
        packageId: current.id,
        customerId: current.customerId,
        customerName: customer?.fullName,
        type: 'package',
        itemName: current.serviceName,
        amount: input.amount,
        method: input.method,
        paidAt: input.paidAt,
        note: input.note?.trim() || undefined,
      };

      const updatedPkg = await repo.collectPayment(current, record);
      setPackages((prev) => prev.map((p) => (p.id === updatedPkg.id ? updatedPkg : p)));
      setPayments((prev) => sortPayments([record, ...prev]));
      return updatedPkg;
    },
    [repo]
  );

  const recordQuickSale = useCallback(
    async (input: QuickSaleInput): Promise<PaymentRecord> => {
      const record = quickSaleRecord(input, settings.technicians);
      const visit = await repo.saveQuickSale(record);
      if (record.customerId) syncVisit(record.customerId, visit);
      setPayments(prev => sortPayments([record, ...prev.filter(p => p.id !== record.id)]));
      return record;
    },
    [repo, syncVisit, settings.technicians]
  );

  const deletePayment = useCallback(
    async (payment: PaymentRecord) => {
      const updatedPkg = await repo.deletePayment(payment);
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
    async (value: SpaAppointment, previous?: SpaAppointment) => {
      await repo.saveAppointment(value, previous);
      setAppointments((prev) =>
        sortAppointments([...prev.filter((a) => a.id !== value.id), value])
      );
    },
    [repo]
  );

  const deleteAppointment = useCallback(
    async (appointment: SpaAppointment) => {
      const { id } = appointment;
      await repo.deleteAppointment(appointment);
      setAppointments((prev) => prev.filter((a) => a.id !== id));
    },
    [repo]
  );

  const exportData = useCallback(() => repo.exportAll(), [repo]);

  const syncPublicCatalog = useCallback(
    () => repo.syncPublicCatalog(settings, services, products),
    [repo, settings, services, products]
  );

  const importData = useCallback(
    async (payload: ExportDataPayload) => {
      await repo.importAll(payload);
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
        syncPublicCatalog,
        editCustomer,
        saveCustomer,
        deleteCustomer,
        listCustomerPhotos,
        updatePhotoDetails: (id, photoId, fields) => repo.updatePhotoDetails(id, photoId, fields),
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
