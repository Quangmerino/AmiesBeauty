import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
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
  Booking,
  BookingStatus,
  Customer,
  CustomerPackage,
  CustomerPhoto,
  ExpenseRecord,
  ExportDataPayload,
  PaymentRecord,
  PaymentType,
  ServiceTemplate,
  SessionLog,
  SlotOverride,
  SpaAppointment,
  SpaProduct,
} from '../types/models';
import { getFirebaseServices } from '../services/firebase/config';
import { getRepository } from '../services/repository';
import { DEFAULT_SETTINGS } from '../services/repository/localRepository';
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
  itemName: string;
  amount: number;
  method: 'cash' | 'transfer';
  paidAt: string;
  customerId?: string;
  customerName?: string;
  technicianName?: string;
  note?: string;
}

interface AppContextValue {
  ready: boolean;
  repoMode: 'local' | 'cloud';
  isAuthenticated: boolean;
  userEmail?: string;
  loginWithEmail: (email: string, password: string, remember?: boolean) => Promise<void>;
  logout: () => Promise<void>;

  settings: AppSettings;
  services: ServiceTemplate[];
  customers: Customer[];
  packages: CustomerPackage[];
  sessionLogs: SessionLog[];
  payments: PaymentRecord[];
  expenses: ExpenseRecord[];
  bookings: Booking[];
  slotOverrides: SlotOverride[];
  appointments: SpaAppointment[];
  products: SpaProduct[];
  pendingBookingsCount: number;
  todayBookingsCount: number;

  refreshAll: () => Promise<void>;
  saveSettings: (settings: AppSettings) => Promise<void>;
  saveService: (service: ServiceTemplate) => Promise<void>;
  deleteService: (id: string) => Promise<void>;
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
  markPackageReminded: (pkgId: string, snoozeDate?: string) => Promise<void>;
  checkinSession: (input: CheckinInput) => Promise<{ pkg: CustomerPackage; log: SessionLog }>;
  undoSessionLog: (log: SessionLog) => Promise<void>;
  recordPayment: (input: PaymentInput) => Promise<CustomerPackage>;
  recordQuickSale: (input: QuickSaleInput) => Promise<PaymentRecord>;
  deletePayment: (payment: PaymentRecord) => Promise<void>;
  saveExpense: (expense: ExpenseRecord) => Promise<void>;
  deleteExpense: (id: string) => Promise<void>;
  saveBooking: (booking: Booking) => Promise<void>;
  updateBookingStatus: (bookingId: string, status: BookingStatus) => Promise<void>;
  deleteBooking: (id: string) => Promise<void>;
  saveSlotOverride: (override: SlotOverride) => Promise<void>;
  saveAppointment: (appointment: SpaAppointment) => Promise<void>;
  deleteAppointment: (id: string) => Promise<void>;
  saveProduct: (product: SpaProduct) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  exportData: () => Promise<ExportDataPayload>;
  importData: (payload: ExportDataPayload) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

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

function sortBookings(list: Booking[]): Booking[] {
  return [...list].sort((a, b) => {
    const dateCmp = a.date.localeCompare(b.date);
    return dateCmp !== 0 ? dateCmp : a.timeSlot.localeCompare(b.timeSlot);
  });
}

export function AppProvider({ children }: { children: ReactNode }) {
  const repo = useMemo(() => getRepository(), []);
  const [ready, setReady] = useState(false);
  const [userEmail, setUserEmail] = useState<string | undefined>(undefined);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [services, setServices] = useState<ServiceTemplate[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [packages, setPackages] = useState<CustomerPackage[]>([]);
  const [sessionLogs, setSessionLogs] = useState<SessionLog[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [slotOverrides, setSlotOverrides] = useState<SlotOverride[]>([]);
  const [appointments, setAppointments] = useState<SpaAppointment[]>([]);
  const [products, setProducts] = useState<SpaProduct[]>([]);

  const refreshAll = useCallback(async () => {
    const [
      nextSettings,
      nextServices,
      nextCustomers,
      nextPackages,
      nextLogs,
      nextPayments,
      nextExpenses,
      nextBookings,
      nextOverrides,
      nextAppointments,
      nextProducts,
    ] = await Promise.all([
      repo.getSettings(),
      repo.listServices(),
      repo.listCustomers(),
      repo.listPackages(),
      repo.listSessionLogs(),
      repo.listPayments(),
      repo.listExpenses().catch(() => [] as ExpenseRecord[]),
      repo.listBookings(),
      repo.listSlotOverrides(),
      repo.listAppointments(),
      repo.listProducts(),
    ]);
    setSettings(nextSettings);
    setServices(nextServices);
    setCustomers(nextCustomers);
    setPackages(nextPackages);
    setSessionLogs(nextLogs);
    setPayments(nextPayments);
    setExpenses(nextExpenses);
    setBookings(nextBookings);
    setSlotOverrides(nextOverrides);
    setAppointments(nextAppointments);
    setProducts(nextProducts);
  }, [repo]);

  useEffect(() => {
    let active = true;

    if (repo.mode === 'local') {
      (async () => {
        await repo.init();
        await refreshAll();
        if (active) {
          setIsAuthenticated(true);
          setReady(true);
        }
      })();
      return () => {
        active = false;
      };
    }

    const { auth } = getFirebaseServices();
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      if (user) {
        setUserEmail(user.email || undefined);
        setIsAuthenticated(true);
        try {
          await repo.init();
          await refreshAll();
        } finally {
          if (active) setReady(true);
        }
      } else {
        setUserEmail(undefined);
        setIsAuthenticated(false);
        setReady(true);
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [repo, refreshAll]);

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
    if (repo.mode === 'cloud') {
      const { auth } = getFirebaseServices();
      await signOut(auth);
    } else {
      setIsAuthenticated(false);
    }
  }, [repo.mode]);

  const saveSettings = useCallback(
    async (next: AppSettings) => {
      await repo.saveSettings(next);
      setSettings(next);
    },
    [repo]
  );

  const saveService = useCallback(
    async (service: ServiceTemplate) => {
      await repo.saveService(service);
      setServices((prev) => {
        const idx = prev.findIndex((s) => s.id === service.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = service;
          return next;
        }
        return [...prev, service];
      });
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

  const saveCustomer = useCallback(
    async (customer: Customer) => {
      await repo.saveCustomer(customer);
      const { skinPhotos: _photos, ...light } = customer;
      const stored = repo.mode === 'cloud' ? light : customer;
      setCustomers((prev) =>
        sortCustomers([...prev.filter((c) => c.id !== customer.id), stored])
      );
    },
    [repo]
  );

  const deleteCustomer = useCallback(
    async (id: string) => {
      await repo.deleteCustomer(id);
      setCustomers((prev) => prev.filter((c) => c.id !== id));
      setPackages((prev) => prev.filter((p) => p.customerId !== id));
      setSessionLogs((prev) => prev.filter((l) => l.customerId !== id));
      setPayments((prev) => prev.filter((p) => p.customerId !== id));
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
      const tasks: Promise<void>[] = [repo.savePackage(pkg)];
      let createdPayment: PaymentRecord | null = null;
      let createdLog: SessionLog | null = null;

      if (initialPayment && initialPayment.amount > 0) {
        const customer = customers.find((c) => c.id === pkg.customerId);
        createdPayment = {
          id: generateId('pay'),
          packageId: pkg.id,
          customerId: pkg.customerId,
          customerName: customer?.fullName,
          type: 'package',
          itemName: pkg.serviceName,
          amount: initialPayment.amount,
          method: initialPayment.method,
          paidAt: initialPayment.paidAt,
          note: initialPayment.note || 'Thanh toán khi mở gói',
        };
        tasks.push(repo.savePayment(createdPayment));
      }

      if (initialSession && pkg.usedSessions > 0) {
        createdLog = {
          id: generateId('log'),
          packageId: pkg.id,
          customerId: pkg.customerId,
          sessionNumber: 1,
          date: pkg.purchasedAt,
          technicianName: initialSession.technicianName?.trim() || undefined,
          skinStatusNote:
            initialSession.skinStatusNote?.trim() || 'Thực hiện buổi đầu tiên khi mở gói.',
          nextSuggestedDate: pkg.nextDueDate,
          createdAt: new Date().toISOString(),
        };
        tasks.push(repo.saveSessionLog(createdLog));
      }

      await Promise.all(tasks);

      setPackages((prev) => {
        const exists = prev.some((p) => p.id === pkg.id);
        return exists ? prev.map((p) => (p.id === pkg.id ? pkg : p)) : [pkg, ...prev];
      });
      if (createdPayment) {
        setPayments((prev) => sortPayments([createdPayment!, ...prev]));
      }
      if (createdLog) {
        setSessionLogs((prev) => sortLogs([createdLog!, ...prev]));
      }
    },
    [repo, customers]
  );

  const deletePackage = useCallback(
    async (id: string) => {
      await repo.deletePackage(id);
      setPackages((prev) => prev.filter((p) => p.id !== id));
      setSessionLogs((prev) => prev.filter((l) => l.packageId !== id));
      setPayments((prev) => prev.filter((p) => p.packageId !== id));
    },
    [repo]
  );

  const markPackageReminded = useCallback(
    async (pkgId: string, snoozeDate?: string) => {
      const target = packages.find((p) => p.id === pkgId);
      if (!target) return;
      const updated: CustomerPackage = {
        ...target,
        lastRemindedAt: todayISO(),
        nextDueDate: snoozeDate || target.nextDueDate,
      };
      await repo.savePackage(updated);
      setPackages((prev) => prev.map((p) => (p.id === pkgId ? updated : p)));
    },
    [packages, repo]
  );

  const checkinSession = useCallback(
    async (input: CheckinInput): Promise<{ pkg: CustomerPackage; log: SessionLog }> => {
      const nextUsed = Math.min(input.pkg.totalSessions, input.pkg.usedSessions + 1);
      const isDone = nextUsed >= input.pkg.totalSessions;
      const computedNextDate =
        input.nextSuggestedDate ||
        (isDone ? undefined : addDaysISO(input.date, input.pkg.cycleDays));

      const updatedPkg: CustomerPackage = {
        ...input.pkg,
        usedSessions: nextUsed,
        nextDueDate: computedNextDate,
        lastRemindedAt: undefined,
        status: isDone ? 'completed' : 'active',
      };

      const log: SessionLog = {
        id: generateId('log'),
        packageId: input.pkg.id,
        customerId: input.pkg.customerId,
        sessionNumber: nextUsed,
        date: input.date,
        technicianName: input.technicianName?.trim() || undefined,
        skinStatusNote: input.skinStatusNote.trim(),
        nextSuggestedDate: computedNextDate,
        createdAt: new Date().toISOString(),
      };

      const tasks: Promise<void>[] = [
        repo.savePackage(updatedPkg),
        repo.saveSessionLog(log),
      ];

      if (input.photos && input.photos.length > 0) {
        for (const p of input.photos) {
          const photo: CustomerPhoto = {
            id: generateId('photo'),
            dataUrl: p.dataUrl,
            takenAt: input.date,
            sessionLogId: log.id,
            tag: p.tag || 'progress',
            caption: p.caption || `Buổi #${nextUsed} - ${input.pkg.serviceName}`,
          };
          tasks.push(repo.saveCustomerPhoto(input.pkg.customerId, photo));
        }
      }

      await Promise.all(tasks);
      setPackages((prev) => prev.map((p) => (p.id === updatedPkg.id ? updatedPkg : p)));
      setSessionLogs((prev) => sortLogs([log, ...prev]));
      return { pkg: updatedPkg, log };
    },
    [repo]
  );

  const undoSessionLog = useCallback(
    async (log: SessionLog) => {
      await repo.deleteSessionLog(log.id);
      const remainingLogs = sessionLogs
        .filter((l) => l.id !== log.id && l.packageId === log.packageId)
        .sort((a, b) => b.date.localeCompare(a.date));

      const targetPkg = packages.find((p) => p.id === log.packageId);
      if (targetPkg) {
        const nextUsed = Math.max(0, targetPkg.usedSessions - 1);
        const latestLog = remainingLogs[0];
        const nextDueDate =
          latestLog?.nextSuggestedDate ||
          (latestLog ? addDaysISO(latestLog.date, targetPkg.cycleDays) : targetPkg.purchasedAt);
        const updatedPkg: CustomerPackage = {
          ...targetPkg,
          usedSessions: nextUsed,
          status:
            targetPkg.status === 'paused'
              ? 'paused'
              : nextUsed >= targetPkg.totalSessions
                ? 'completed'
                : 'active',
          nextDueDate: nextUsed >= targetPkg.totalSessions ? undefined : nextDueDate,
        };
        await repo.savePackage(updatedPkg);
        setPackages((prev) => prev.map((p) => (p.id === updatedPkg.id ? updatedPkg : p)));
      }
      setSessionLogs((prev) => prev.filter((l) => l.id !== log.id));
    },
    [packages, sessionLogs, repo]
  );

  const recordPayment = useCallback(
    async (input: PaymentInput): Promise<CustomerPackage> => {
      const nextPaid = Math.min(
        input.pkg.totalPrice,
        input.pkg.paidAmount + Math.max(0, input.amount)
      );
      const updatedPkg: CustomerPackage = {
        ...input.pkg,
        paidAmount: nextPaid,
      };
      const customer = customers.find((c) => c.id === input.pkg.customerId);
      const record: PaymentRecord = {
        id: generateId('pay'),
        packageId: input.pkg.id,
        customerId: input.pkg.customerId,
        customerName: customer?.fullName,
        type: 'package',
        itemName: input.pkg.serviceName,
        amount: input.amount,
        method: input.method,
        paidAt: input.paidAt,
        note: input.note?.trim() || undefined,
      };

      await Promise.all([repo.savePackage(updatedPkg), repo.savePayment(record)]);
      setPackages((prev) => prev.map((p) => (p.id === updatedPkg.id ? updatedPkg : p)));
      setPayments((prev) => sortPayments([record, ...prev]));
      return updatedPkg;
    },
    [repo, customers]
  );

  const recordQuickSale = useCallback(
    async (input: QuickSaleInput): Promise<PaymentRecord> => {
      const record: PaymentRecord = {
        id: generateId('pay'),
        type: input.type,
        itemName: input.itemName.trim(),
        amount: Math.max(0, input.amount),
        method: input.method,
        paidAt: input.paidAt,
        customerId: input.customerId || undefined,
        customerName: input.customerName?.trim() || undefined,
        technicianName: input.technicianName?.trim() || undefined,
        note: input.note?.trim() || undefined,
      };
      await repo.savePayment(record);
      setPayments((prev) => sortPayments([record, ...prev]));
      return record;
    },
    [repo]
  );

  const deletePayment = useCallback(
    async (payment: PaymentRecord) => {
      await repo.deletePayment(payment.id);
      if (payment.packageId) {
        const targetPkg = packages.find((p) => p.id === payment.packageId);
        if (targetPkg) {
          const updatedPkg: CustomerPackage = {
            ...targetPkg,
            paidAmount: Math.max(0, targetPkg.paidAmount - payment.amount),
          };
          await repo.savePackage(updatedPkg);
          setPackages((prev) => prev.map((p) => (p.id === updatedPkg.id ? updatedPkg : p)));
        }
      }
      setPayments((prev) => prev.filter((p) => p.id !== payment.id));
    },
    [packages, repo]
  );

  const saveExpense = useCallback(
    async (expense: ExpenseRecord) => {
      await repo.saveExpense(expense);
      setExpenses((prev) =>
        sortExpenses([...prev.filter((e) => e.id !== expense.id), expense])
      );
    },
    [repo]
  );

  const deleteExpense = useCallback(
    async (id: string) => {
      await repo.deleteExpense(id);
      setExpenses((prev) => prev.filter((e) => e.id !== id));
    },
    [repo]
  );

  const saveBooking = useCallback(
    async (booking: Booking) => {
      await repo.saveBooking(booking);
      setBookings((prev) =>
        sortBookings([...prev.filter((b) => b.id !== booking.id), booking])
      );
    },
    [repo]
  );

  const updateBookingStatus = useCallback(
    async (bookingId: string, status: BookingStatus) => {
      const target = bookings.find((b) => b.id === bookingId);
      if (!target) return;
      const updated: Booking = {
        ...target,
        status,
        updatedAt: new Date().toISOString(),
      };
      await repo.saveBooking(updated);
      setBookings((prev) => prev.map((b) => (b.id === bookingId ? updated : b)));
    },
    [bookings, repo]
  );

  const deleteBooking = useCallback(
    async (id: string) => {
      await repo.deleteBooking(id);
      setBookings((prev) => prev.filter((b) => b.id !== id));
    },
    [repo]
  );

  const saveSlotOverride = useCallback(
    async (override: SlotOverride) => {
      await repo.saveSlotOverride(override);
      setSlotOverrides((prev) => [
        ...prev.filter((o) => o.id !== override.id),
        override,
      ]);
    },
    [repo]
  );

  const saveAppointment = useCallback(async (value: SpaAppointment) => {
    await repo.saveAppointment(value);
    setAppointments((prev) => [...prev.filter((a) => a.id !== value.id), value].sort((a,b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`)));
  }, [repo]);
  const deleteAppointment = useCallback(async (id: string) => {
    await repo.deleteAppointment(id);
    setAppointments((prev) => prev.filter((a) => a.id !== id));
  }, [repo]);
  const saveProduct = useCallback(async (value: SpaProduct) => {
    await repo.saveProduct(value);
    setProducts((prev) => [...prev.filter((p) => p.id !== value.id), value]);
  }, [repo]);
  const deleteProduct = useCallback(async (id: string) => {
    await repo.deleteProduct(id);
    setProducts((prev) => prev.filter((p) => p.id !== id));
  }, [repo]);

  const exportData = useCallback(() => repo.exportAll(), [repo]);

  const importData = useCallback(
    async (payload: ExportDataPayload) => {
      await repo.importAll(payload);
      await refreshAll();
    },
    [repo, refreshAll]
  );

  const pendingBookingsCount = useMemo(
    () => bookings.filter((b) => b.status === 'pending').length,
    [bookings]
  );

  const todayBookingsCount = useMemo(() => {
    const today = todayISO();
    return bookings.filter(
      (b) => b.date === today && (b.status === 'confirmed' || b.status === 'pending')
    ).length;
  }, [bookings]);

  return (
    <AppContext.Provider
      value={{
        ready,
        repoMode: repo.mode,
        isAuthenticated,
        userEmail,
        loginWithEmail,
        logout,
        settings,
        services,
        customers,
        packages,
        sessionLogs,
        payments,
        expenses,
        bookings,
        slotOverrides,
        appointments,
        products,
        pendingBookingsCount,
        todayBookingsCount,
        refreshAll,
        saveSettings,
        saveService,
        deleteService,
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
        recordPayment,
        recordQuickSale,
        deletePayment,
        saveExpense,
        deleteExpense,
        saveBooking,
        updateBookingStatus,
        deleteBooking,
        saveSlotOverride,
        saveAppointment,
        deleteAppointment,
        saveProduct,
        deleteProduct,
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
