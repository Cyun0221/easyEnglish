import { AlertCircle, ArrowLeft, KeyRound, Loader2, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export function Spinner({ size = 16 }: { size?: number }) {
  return <Loader2 size={size} className="spin" aria-hidden="true" />;
}

export function ErrorBanner({ message, onClose }: { message: string; onClose?: () => void }) {
  if (!message) return null;
  return (
    <div className="banner error" role="alert">
      <AlertCircle size={17} aria-hidden="true" />
      <span>{message}</span>
      {onClose && (
        <button className="banner-close" onClick={onClose} aria-label="关闭提示">
          ×
        </button>
      )}
    </div>
  );
}

export function ProgressBar({
  value,
  max,
  tone = 'brand',
}: {
  value: number;
  max: number;
  tone?: 'brand' | 'accent' | 'amber';
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div
      className="progress"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.min(value, max)}
    >
      <div className={`progress-fill tone-${tone}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function ScoreBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="score-row">
      <span className="score-label">{label}</span>
      <div className="score-dots" aria-label={`${value} / 5`}>
        {[1, 2, 3, 4, 5].map((n) => (
          <span key={n} className={`score-dot ${n <= value ? 'on' : ''}`} />
        ))}
      </div>
      <span className="score-num">{value}/5</span>
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  desc,
  children,
}: {
  icon: LucideIcon;
  title: string;
  desc?: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Icon size={22} strokeWidth={1.8} aria-hidden="true" />
      </div>
      <h3>{title}</h3>
      {desc && <p>{desc}</p>}
      {children && <div className="empty-actions">{children}</div>}
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  desc,
  actions,
  corner,
  onBack,
}: {
  eyebrow?: string;
  title: string;
  desc?: string;
  actions?: ReactNode;
  corner?: ReactNode;
  onBack?: () => void;
}) {
  return (
    <header className={`page-header ${onBack ? 'has-back' : ''}`}>
      <div className="page-header-text">
        <div className="page-header-top">
          <div className="page-header-leading">
            {onBack && (
              <button type="button" className="back-btn" onClick={onBack} aria-label="返回来源页面">
                <ArrowLeft size={18} aria-hidden="true" />
              </button>
            )}
            {eyebrow && <div className="eyebrow">{eyebrow}</div>}
          </div>
          {corner && <div className="page-header-corner">{corner}</div>}
        </div>
        <h1>{title}</h1>
        {desc && <p>{desc}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}

export function ContextNotice({
  children,
  actionLabel,
  onAction,
  icon: Icon = KeyRound,
}: {
  children: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  icon?: LucideIcon;
}) {
  return (
    <div className="context-notice">
      <Icon size={16} strokeWidth={1.8} aria-hidden="true" />
      <span>{children}</span>
      {actionLabel && onAction && (
        <button type="button" className="text-btn" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}
