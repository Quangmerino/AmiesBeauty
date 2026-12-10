import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { Sparkles, Lock, Mail, ArrowRight } from 'lucide-react';
import { useApp } from '../store/AppContext';

export function LoginPage() {
  const {
    ready,
    isAuthenticated,
    loginWithPin,
    loginWithEmail,
    skipDemoLogin,
    settings,
    repoMode,
  } = useApp();

  const [pin, setPin] = useState('');
  const [email, setEmail] = useState(
    () => localStorage.getItem('amies_last_email') || ''
  );
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!ready) {
    return (
      <div className="min-h-screen bg-spa-cream flex flex-col items-center justify-center p-6 text-center">
        <div className="w-12 h-12 rounded-2xl bg-spa-rose/20 animate-pulse mb-3" />
        <p className="text-sm font-medium text-spa-muted">
          Đang kết nối hệ thống...
        </p>
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  const handlePinSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!loginWithPin(pin, rememberMe)) {
      setError('Mã PIN chưa đúng. (Mặc định Local Demo: 1234)');
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await loginWithEmail(email, password, rememberMe);
    } catch {
      setError('Email hoặc mật khẩu không đúng.');
    } finally {
      setLoading(false);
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
            {repoMode === 'cloud'
              ? 'Đăng nhập tài khoản Quản trị Cloud (Firebase)'
              : 'Hệ thống quản trị Khách hàng, Hồ sơ da & Liệu trình'}
          </p>
        </div>

        {repoMode === 'cloud' ? (
          <form onSubmit={handleEmailSubmit} method="post" className="space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-semibold text-spa-plum mb-1.5"
              >
                Email quản trị
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-spa-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@amiesspa.vn"
                  className="w-full pl-10 pr-4 py-3 rounded-2xl border border-spa-border bg-spa-cream/60 text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold text-spa-plum mb-1.5"
              >
                Mật khẩu
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-spa-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-4 py-3 rounded-2xl border border-spa-border bg-spa-cream/60 text-sm focus:outline-none focus:ring-2 focus:ring-spa-rose/40"
                />
              </div>
              {error && <p className="text-xs text-red-600 mt-1.5">{error}</p>}
            </div>

            <label className="flex items-center gap-2 text-xs text-spa-plum cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-4 h-4 accent-spa-rose rounded"
              />
              <span>Ghi nhớ đăng nhập (tự động vào app lần sau)</span>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-spa-rose to-spa-rose-deep text-white font-semibold text-sm shadow-soft flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <span>{loading ? 'Đang đăng nhập...' : 'Đăng nhập'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <p className="text-[11px] text-center text-spa-muted leading-relaxed">
              Mẹo: Khi đăng nhập trên iPhone/Android, chọn <strong>Lưu mật khẩu</strong> để tự động điền bằng Face ID / Vân tay.
            </p>
          </form>
        ) : (
          <>
            <form onSubmit={handlePinSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="login-pin"
                  className="block text-xs font-semibold text-spa-plum mb-1.5"
                >
                  Mã PIN Quản lý
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-spa-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-pin"
                    name="pin"
                    type="password"
                    inputMode="numeric"
                    autoComplete="current-password"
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

              <label className="flex items-center gap-2 text-xs text-spa-plum cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 accent-spa-rose rounded"
                />
                <span>Ghi nhớ đăng nhập</span>
              </label>

              <button
                type="submit"
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-spa-rose to-spa-rose-deep text-white font-semibold text-sm shadow-soft flex items-center justify-center gap-2 active:scale-[0.99] transition-transform"
              >
                <span>Đăng nhập Quản trị</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <button
              type="button"
              onClick={skipDemoLogin}
              className="w-full py-2.5 rounded-2xl border border-spa-border bg-spa-rose-soft text-spa-rose-deep text-xs font-semibold hover:bg-spa-rose/15 transition-colors"
            >
              Vào nhanh chế độ Local Demo (không cần PIN)
            </button>
          </>
        )}
      </div>
    </div>
  );
}
