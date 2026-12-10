import { Navigate, Outlet } from 'react-router-dom';
import { useApp } from '../../store/AppContext';

export function AuthGuard() {
  const { ready, isAuthenticated } = useApp();

  if (!ready) {
    return (
      <div className="min-h-screen bg-spa-cream flex flex-col items-center justify-center p-6 text-center">
        <div className="w-12 h-12 rounded-2xl bg-spa-rose/20 animate-pulse mb-3" />
        <p className="text-sm font-medium text-spa-muted">
          Đang tải dữ liệu Amies Spa & Beauty...
        </p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}
