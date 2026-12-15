import { useId, useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { Sparkles, Lock, Mail, ArrowRight, AlertTriangle } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { Button, CheckboxRow, Field, Input } from '../components/ui/form';
import { FormErrorBanner } from '../components/ui/FormErrorBanner';

export function LoginPage() {
  const {
    ready,
    isAuthenticated,
    loginWithEmail,
    settings,
    hasCloud,
  } = useApp();

  const emailId = useId();
  const passwordId = useId();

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

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('Vui lòng nhập đầy đủ email và mật khẩu.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await loginWithEmail(email.trim(), password, rememberMe);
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
            Hệ thống quản trị Khách hàng, Hồ sơ da &amp; Liệu trình
          </p>
        </div>

        {!hasCloud && (
          <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-2 text-xs text-amber-800">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            <span>
              Chưa phát hiện cấu hình Firebase (`VITE_FIREBASE_*`) trong bản build này. Hãy kiểm tra GitHub Secrets và chạy lại deploy.
            </span>
          </div>
        )}

        <form onSubmit={handleEmailSubmit} method="post" className="space-y-4">
          <Field label="Email quản trị" htmlFor={emailId} required>
            <Input
              id={emailId}
              name="email"
              type="email"
              inputMode="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError('');
              }}
              placeholder="huongspa90@gmail.com"
              leftIcon={<Mail className="w-4 h-4" />}
              invalid={Boolean(error)}
            />
          </Field>

          <Field label="Mật khẩu" htmlFor={passwordId} required>
            <Input
              id={passwordId}
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError('');
              }}
              placeholder="••••••••"
              leftIcon={<Lock className="w-4 h-4" />}
              invalid={Boolean(error)}
            />
          </Field>

          <FormErrorBanner message={error} />

          <CheckboxRow checked={rememberMe} onChange={setRememberMe}>
            <span className="text-xs text-spa-plum">
              Ghi nhớ đăng nhập (tự động vào app lần sau)
            </span>
          </CheckboxRow>

          <Button
            type="submit"
            variant="primary"
            size="md"
            block
            loading={loading}
            disabled={!hasCloud}
          >
            <span>{loading ? 'Đang đăng nhập...' : 'Đăng nhập'}</span>
            {!loading && <ArrowRight className="w-4 h-4" />}
          </Button>

          <p className="text-xs text-center text-spa-muted leading-relaxed">
            Mẹo: Chọn <strong>Lưu mật khẩu</strong> trên iPhone/Android để tự động điền bằng Face ID / Vân tay.
          </p>
        </form>
      </div>
    </div>
  );
}
