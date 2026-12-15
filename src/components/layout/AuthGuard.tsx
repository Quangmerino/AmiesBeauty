import { useState } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { AlertTriangle, RefreshCw, LogOut } from 'lucide-react';
import { useApp } from '../../store/AppContext';

export function AuthGuard() {
  const { ready, isAuthenticated, loadError, retryLoad, logout, userEmail } = useApp();
  const [retrying, setRetrying] = useState(false);

  if (!ready) {
    return (
      <div className="min-h-screen bg-spa-cream flex flex-col items-center justify-center p-6 text-center">
        <div className="w-12 h-12 rounded-2xl bg-spa-rose/20 animate-pulse mb-3" />
        <p className="text-sm font-medium text-spa-muted">
          Đang tải dữ liệu Amies Spa &amp; Beauty...
        </p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-spa-cream flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-sm bg-white border border-spa-border rounded-3xl p-6 space-y-4 text-center shadow-card">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-red-50 text-red-600 flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-base font-bold text-spa-plum">Chưa tải được dữ liệu</h1>
            <p className="text-sm text-spa-muted leading-relaxed">{loadError}</p>
            {userEmail && (
              <p className="text-xs text-spa-muted">Đang đăng nhập: {userEmail}</p>
            )}
          </div>
          <button
            type="button"
            disabled={retrying}
            onClick={async () => {
              setRetrying(true);
              try {
                await retryLoad();
              } finally {
                setRetrying(false);
              }
            }}
            className="w-full h-11 rounded-xl bg-spa-rose text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${retrying ? 'animate-spin' : ''}`} />
            <span>{retrying ? 'Đang thử lại...' : 'Thử lại'}</span>
          </button>
          <button
            type="button"
            onClick={() => logout()}
            className="w-full h-11 rounded-xl border border-spa-border text-sm font-semibold text-spa-muted flex items-center justify-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            <span>Đăng xuất / Đổi tài khoản</span>
          </button>
        </div>
      </div>
    );
  }

  return <Outlet />;
}
