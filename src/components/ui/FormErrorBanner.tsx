import { AlertCircle } from 'lucide-react';

interface FormErrorBannerProps {
  message?: string | null;
}

export function FormErrorBanner({ message }: FormErrorBannerProps) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="p-2.5 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-700"
    >
      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
      <span className="leading-relaxed font-medium">{message}</span>
    </div>
  );
}
