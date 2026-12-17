import { lazy, Suspense } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './store/AppContext';
import { ToastProvider } from './components/ui/Toast';
import { AuthGuard } from './components/layout/AuthGuard';
import { LoginPage } from './pages/LoginPage';

const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const BookingAdminPage = lazy(() =>
  import('./pages/BookingAdminPage').then((m) => ({ default: m.BookingAdminPage }))
);
const CustomersPage = lazy(() =>
  import('./pages/CustomersPage').then((m) => ({ default: m.CustomersPage }))
);
const CustomerDetailPage = lazy(() =>
  import('./pages/CustomerDetailPage').then((m) => ({ default: m.CustomerDetailPage }))
);
const FinancePage = lazy(() =>
  import('./pages/FinancePage').then((m) => ({ default: m.FinancePage }))
);
const DebtsPage = lazy(() =>
  import('./pages/DebtsPage').then((m) => ({ default: m.DebtsPage }))
);
const CatalogPage = lazy(() =>
  import('./pages/CatalogPage').then((m) => ({ default: m.CatalogPage }))
);
const NewsPage = lazy(() =>
  import('./pages/NewsPage').then((m) => ({ default: m.NewsPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);

function PageLoader() {
  return (
    <div className="min-h-screen bg-spa-cream flex flex-col items-center justify-center p-6">
      <div className="w-10 h-10 rounded-2xl bg-spa-rose/20 animate-pulse mb-2" />
      <p className="text-xs text-spa-muted">Đang tải...</p>
    </div>
  );
}

export function App() {
  return (
    <ToastProvider>
      <AppProvider>
        <HashRouter>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/login" element={<LoginPage />} />

              <Route element={<AuthGuard />}>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/bookings" element={<BookingAdminPage />} />
                <Route path="/customers" element={<CustomersPage />} />
                <Route path="/customers/:id" element={<CustomerDetailPage />} />
                <Route path="/finance" element={<FinancePage />} />
                <Route path="/debts" element={<DebtsPage />} />
                <Route path="/catalog" element={<CatalogPage />} />
                <Route path="/news" element={<NewsPage />} />
                <Route path="/settings" element={<SettingsPage />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </HashRouter>
      </AppProvider>
    </ToastProvider>
  );
}

export default App;
