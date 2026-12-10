import { useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Sparkles, Lock, ArrowRight, CalendarPlus } from 'lucide-react';
import { useApp } from '../store/AppContext';

export function LoginPage() {
  const { isAuthenticated, loginWithPin, skipDemoLogin, settings, repoMode } = useApp();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!loginWithPin(pin)) {
      setError('Mã PIN chưa đúng. (Mặc định Local Demo: 1234)');
    }
  };

  return (
    <div className="min-h-screen bg-spa-cream flex flex-col items-center justify-center px-5 py-8">
      <div className="w-full max-w-sm bg-white border border-spa-border rounded-3xl shadow-card p-6 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-spa-rose to-spa-rose-deep text-white flex items-center justify-center shadow-soft">
            <Sparkles className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-bold text-spa-plum">{settings.spaName}</h1>
          <p className="text-xs text-spa-muted">
            Cổng quản trị Khách hàng, Liệu trình & Đặt lịch
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-spa-plum mb-1.5">
              Mã PIN Quản lý
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-spa-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                inputMode="numeric"
                value={pin}
                onChange={(e) => {
                  setPin(e.target.value);
                  setError('');
                }}
                placeholder="Nhập PIN (mặc định: 1234)"
                className="w-full pl-10 pr-4 py-3 rounded-2xl border border-spa-border bg-spa-cream/60 text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
              />
            </div>
            {error && <p className="text-xs text-red-600 mt-1.5">{error}</p>}
          </div>

          <button
            type="submit"
            className="w-full py-3 rounded-2xl bg-gradient-to-r from-spa-rose to-spa-rose-deep text-white font-semibold text-sm shadow-soft flex items-center justify-center gap-2 active:scale-[0.99] transition-transform"
          >
            <span>Đăng nhập Quản trị</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {repoMode === 'local' && (
          <button
            type="button"
            onClick={skipDemoLogin}
            className="w-full py-2.5 rounded-2xl border border-spa-border bg-spa-rose-soft text-spa-rose-deep text-xs font-semibold hover:bg-spa-rose/15 transition-colors"
          >
            Vào nhanh chế độ Local Demo (không cần PIN)
          </button>
        )}

        <div className="pt-4 border-t border-spa-border text-center">
          <p className="text-xs text-spa-muted mb-2">Bạn là khách hàng muốn đặt lịch?</p>
          <Link
            to="/book"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-spa-rose-deep hover:underline"
          >
            <CalendarPlus className="w-4 h-4" />
            <span>Mở Trang Đặt Lịch Online</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
