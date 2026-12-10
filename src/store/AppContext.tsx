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
  ExportDataPayload,
  PaymentRecord,
  ServiceTemplate,
  SessionLog,
  SlotOverride,
} from '../types/models';
import { getFirebaseServices } from '../services/firebase/config';
import { getRepository } from '../services/repository';
import { DEFAULT_SETTINGS } from '../services/repository/localRepository';
import { addDaysISO, generateId } from '../utils/format';

const AUTH_KEY = 'amies_admin_auth';

interface CheckinInput {
  pkg: CustomerPackage;
  date: string;
  technicianName?: string;
  skinStatusNote: string;
  nextSuggestedDate?: string;
}

interface PaymentInput {
  pkg: CustomerPackage;
  amount: number;
  method: 'cash' | 'transfer';
  paidAt: string;
  note?: string;
}

interface AppContextValue {
  ready: boolean;
  repoMode: 'local' | 'cloud';
  isAuthenticated: boolean;
  userEmail?: string;
  loginWithPin: (pin: string, remember?: boolean) => boolean;
  loginWithEmail: (email: string, password: string, remember?: boolean) => Promise<void>;
  skipDemoLogin: () => void;
  logout: () => Promise<void>;

  settings: AppSettings;
  services: ServiceTemplate[];
  customers: Customer[];
  packages: CustomerPackage[];
  sessionLogs: SessionLog[];
  payments: PaymentRecord[];
  bookings: Booking[];
  slotOverrides: SlotOverride[];
  pendingBookingsCount: number;

  refreshAll: () => Promise<void>;
  saveSettings: (settings: AppSettings) => Promise<void>;
  saveService: (service: ServiceTemplate) => Promise<void>;
  deleteService: (id: string) => Promise<void>;
  saveCustomer: (customer: Customer) => Promise<void>;
  deleteCustomer: (id: string) => Promise<void>;
  listCustomerPhotos: (customerId: string) => Promise<CustomerPhoto[]>;
  saveCustomerPhoto: (customerId: string, photo: CustomerPhoto) => Promise<void>;
  deleteCustomerPhoto: (customerId: string, photoId: string) => Promise<void>;
  savePackage: (pkg: CustomerPackage, initialPayment?: Omit<PaymentInput, 'pkg'>) => Promise<void>;
  deletePackage: (id: string) => Promise<void>;
  checkinSession: (input: CheckinInput) => Promise<CustomerPackage>;
  recordPayment: (input: PaymentInput) => Promise<CustomerPackage>;
  saveBooking: (booking: Booking) => Promise<void>;
  updateBookingStatus: (bookingId: string, status: BookingStatus) => Promise<void>;
  deleteBooking: (id: string) => Promise<void>;
  saveSlotOverride: (override: SlotOverride) => Promise<void>;
  exportData: () => Promise<ExportDataPayload>;
  importData: (payload: ExportDataPayload) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const repo = useMemo(() => getRepository(), []);
  const [ready, setReady] = useState(false);
  const [userEmail, setUserEmail] = useState<string | undefined>(undefined);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() =>
    repo.mode === 'local'
      ? localStorage.getItem(AUTH_KEY) === '1' || sessionStorage.getItem(AUTH_KEY) === '1'
      : false
  );

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [services, setServices] = useState<ServiceTemplate[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [packages, setPackages] = useState<CustomerPackage[]>([]);
  const [sessionLogs, setSessionLogs] = useState<SessionLog[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [slotOverrides, setSlotOverrides] = useState<SlotOverride[]>([]);

  const refreshAll = useCallback(async () => {
    const [
      nextSettings,
      nextServices,
      nextCustomers,
      nextPackages,
      nextLogs,
      nextPayments,
      nextBookings,
      nextOverrides,
    ] = await Promise.all([
      repo.getSettings(),
      repo.listServices(),
      repo.listCustomers(),
      repo.listPackages(),
      repo.listSessionLogs(),
      repo.listPayments(),
      repo.listBookings(),
      repo.listSlotOverrides(),
    ]);
    setSettings(nextSettings);
    setServices(nextServices);
    setCustomers(nextCustomers);
    setPackages(nextPackages);
    setSessionLogs(nextLogs);
    setPayments(nextPayments);
    setBookings(nextBookings);
    setSlotOverrides(nextOverrides);
  }, [repo]);

  useEffect(() => {
    let active = true;

    if (repo.mode === 'local') {
      (async () => {
        await repo.init();
        await refreshAll();
        if (active) setReady(true);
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

  const loginWithPin = useCallback(
    (pin: string, remember = true) => {
      const expected = settings.adminPinHash || '1234';
      if (pin.trim() === expected) {
        if (remember) {
          localStorage.setItem(AUTH_KEY, '1');
        } else {
          sessionStorage.setItem(AUTH_KEY, '1');
        }
        setIsAuthenticated(true);
        return true;
      }
      return false;
    },
    [settings.adminPinHash]
  );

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

  const skipDemoLogin = useCallback(() => {
    localStorage.setItem(AUTH_KEY, '1');
    setIsAuthenticated(true);
  }, []);

  const logout = useCallback(async () => {
    localStorage.removeItem(AUTH_KEY);
    sessionStorage.removeItem(AUTH_KEY);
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
      setServices(await repo.listServices());
    },
    [repo]
  );

  const deleteService = useCallback(
    async (id: string) => {
      await repo.deleteService(id);
      setServices(await repo.listServices());
    },
    [repo]
  );

  const saveCustomer = useCallback(
    async (customer: Customer) => {
      await repo.saveCustomer(customer);
      setCustomers(await repo.listCustomers());
    },
    [repo]
  );

  const deleteCustomer = useCallback(
    async (id: string) => {
      await repo.deleteCustomer(id);
      setCustomers(await repo.listCustomers());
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
    async (pkg: CustomerPackage, initialPayment?: Omit<PaymentInput, 'pkg'>) => {
      await repo.savePackage(pkg);
      if (initialPayment && initialPayment.amount > 0) {
        const record: PaymentRecord = {
          id: generateId('pay'),
          packageId: pkg.id,
          customerId: pkg.customerId,
          amount: initialPayment.amount,
          method: initialPayment.method,
          paidAt: initialPayment.paidAt,
          note: initialPayment.note || 'Thanh toán khi mở gói',
        };
        await repo.savePayment(record);
        setPayments(await repo.listPayments());
      }
      setPackages(await repo.listPackages());
    },
    [repo]
  );

  const deletePackage = useCallback(
    async (id: string) => {
      await repo.deletePackage(id);
      setPackages(await repo.listPackages());
    },
    [repo]
  );

  const checkinSession = useCallback(
    async (input: CheckinInput): Promise<CustomerPackage> => {
      const nextUsed = Math.min(input.pkg.totalSessions, input.pkg.usedSessions + 1);
      const isDone = nextUsed >= input.pkg.totalSessions;
      const computedNextDate =
        input.nextSuggestedDate ||
        (isDone ? undefined : addDaysISO(input.date, input.pkg.cycleDays));

      const updatedPkg: CustomerPackage = {
        ...input.pkg,
        usedSessions: nextUsed,
        nextDueDate: computedNextDate,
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

      await Promise.all([repo.savePackage(updatedPkg), repo.saveSessionLog(log)]);
      const [nextPkgs, nextLogs] = await Promise.all([
        repo.listPackages(),
        repo.listSessionLogs(),
      ]);
      setPackages(nextPkgs);
      setSessionLogs(nextLogs);
      return updatedPkg;
    },
    [repo]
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
      const record: PaymentRecord = {
        id: generateId('pay'),
        packageId: input.pkg.id,
        customerId: input.pkg.customerId,
        amount: input.amount,
        method: input.method,
        paidAt: input.paidAt,
        note: input.note?.trim() || undefined,
      };

      await Promise.all([repo.savePackage(updatedPkg), repo.savePayment(record)]);
      const [nextPkgs, nextPays] = await Promise.all([
        repo.listPackages(),
        repo.listPayments(),
      ]);
      setPackages(nextPkgs);
      setPayments(nextPays);
      return updatedPkg;
    },
    [repo]
  );

  const saveBooking = useCallback(
    async (booking: Booking) => {
      await repo.saveBooking(booking);
      setBookings(await repo.listBookings());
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
      setBookings(await repo.listBookings());
    },
    [bookings, repo]
  );

  const deleteBooking = useCallback(
    async (id: string) => {
      await repo.deleteBooking(id);
      setBookings(await repo.listBookings());
    },
    [repo]
  );

  const saveSlotOverride = useCallback(
    async (override: SlotOverride) => {
      await repo.saveSlotOverride(override);
      setSlotOverrides(await repo.listSlotOverrides());
    },
    [repo]
  );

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

  return (
    <AppContext.Provider
      value={{
        ready,
        repoMode: repo.mode,
        isAuthenticated,
        userEmail,
        loginWithPin,
        loginWithEmail,
        skipDemoLogin,
        logout,
        settings,
        services,
        customers,
        packages,
        sessionLogs,
        payments,
        bookings,
        slotOverrides,
        pendingBookingsCount,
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
        checkinSession,
        recordPayment,
        saveBooking,
        updateBookingStatus,
        deleteBooking,
        saveSlotOverride,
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
