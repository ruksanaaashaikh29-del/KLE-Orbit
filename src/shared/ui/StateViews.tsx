import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Inbox,
  Info,
  Loader2,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from './Button.tsx';

export type BannerTone = 'info' | 'success' | 'warning' | 'error';

const BANNER_STYLES: Record<BannerTone, { container: string; icon: typeof Info; role: 'status' | 'alert' }> = {
  info: {
    container: 'border-blue-200 bg-kle-light-blue text-kle-navy',
    icon: Info,
    role: 'status',
  },
  success: {
    container: 'border-kle-success-border bg-kle-success-bg text-kle-success-text',
    icon: CheckCircle2,
    role: 'status',
  },
  warning: {
    container: 'border-kle-warning-border bg-kle-warning-bg text-kle-warning-text',
    icon: AlertTriangle,
    role: 'status',
  },
  error: {
    container: 'border-kle-error-border bg-kle-error-bg text-kle-error-text',
    icon: AlertCircle,
    role: 'alert',
  },
};

/**
 * Inline notification banner pairing icon, text label, and accessible contrast (never hue-only).
 */
export function AlertBanner({
  tone = 'info',
  title,
  description,
  action,
  className = '',
}: {
  tone?: BannerTone;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  const style = BANNER_STYLES[tone];
  const Icon = style.icon;

  return (
    <div
      role={style.role}
      className={`flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-start sm:justify-between ${style.container} ${className}`}
    >
      <div className="flex items-start gap-3">
        <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <div className="min-w-0 text-sm">
          <p className="font-semibold">{title}</p>
          {description && <p className="mt-1 opacity-90">{description}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function LoadingState({
  label = 'Loading content...',
  description,
}: {
  label?: string;
  description?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center rounded-xl border border-kle-border-subtle bg-kle-white px-6 py-12 text-center"
    >
      <Loader2 className="h-6 w-6 animate-spin text-kle-navy" aria-hidden="true" />
      <p className="mt-3 text-sm font-semibold text-kle-navy">{label}</p>
      {description && <p className="mt-1 max-w-md text-xs text-kle-muted">{description}</p>}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-kle-border bg-kle-white px-6 py-12 text-center">
      <Inbox className="h-7 w-7 text-kle-muted" aria-hidden="true" />
      <h2 className="mt-3 text-base font-semibold text-kle-navy">{title}</h2>
      <p className="mt-1 max-w-md text-sm text-kle-muted">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function SuccessState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center rounded-xl border border-kle-success-border bg-kle-success-bg px-6 py-10 text-center"
    >
      <CheckCircle2 className="h-7 w-7 text-kle-success-text" aria-hidden="true" />
      <h2 className="mt-3 text-base font-semibold text-kle-success-text">{title}</h2>
      <p className="mt-1 max-w-md text-sm text-kle-slate">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = 'Unable to load content',
  description,
  onRetry,
}: {
  title?: string;
  description: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-xl border border-kle-error-border bg-kle-error-bg px-6 py-10 text-center"
    >
      <AlertCircle className="h-7 w-7 text-kle-error-text" aria-hidden="true" />
      <h2 className="mt-3 text-base font-semibold text-kle-error-text">{title}</h2>
      <p className="mt-1 max-w-md text-sm text-kle-slate">{description}</p>
      {onRetry && (
        <div className="mt-5">
          <Button variant="primary" size="sm" onClick={onRetry}>
            Try again
          </Button>
        </div>
      )}
    </div>
  );
}
