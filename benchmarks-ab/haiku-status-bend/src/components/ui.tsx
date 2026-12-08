import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { IncidentStatus, MonitorStatus, Severity } from '../types';
import { STATUS_LABEL, dayTone } from '../lib/monitor';

export function StatusBadge({ status, paused = false }: { status: MonitorStatus; paused?: boolean }) {
  if (paused) {
    return <span className="badge badge-paused">Paused</span>;
  }
  return <span className={`badge badge-${status}`}>{STATUS_LABEL[status]}</span>;
}

const SEVERITY_LABEL: Record<Severity, string> = { critical: 'Critical', major: 'Major', minor: 'Minor' };

export function SeverityBadge({ severity }: { severity: Severity }) {
  return <span className={`badge badge-sev-${severity}`}>{SEVERITY_LABEL[severity]}</span>;
}

const INCIDENT_LABEL: Record<IncidentStatus, string> = {
  investigating: 'Investigating',
  identified: 'Identified',
  monitoring: 'Monitoring',
  resolved: 'Resolved',
};

export function IncidentStatusBadge({ status }: { status: IncidentStatus }) {
  return <span className={`badge badge-inc-${status}`}>{INCIDENT_LABEL[status]}</span>;
}

export const INCIDENT_STATUS_LABEL = INCIDENT_LABEL;
export const SEVERITY_LABELS = SEVERITY_LABEL;

interface UptimeBarsProps {
  history: number[];
  label: string;
}

/** Thirty daily bars. Each bar gets a tone from its uptime value. */
export function UptimeBars({ history, label }: UptimeBarsProps) {
  const bad = history.filter((v) => v < 99.9).length;
  return (
    <div className="uptime-bars" role="img" aria-label={`${label}: ${bad} of ${history.length} days below 99.9% uptime`}>
      {history.map((value, index) => (
        <span
          key={index}
          className={`uptime-bar uptime-bar-${dayTone(value)}`}
          title={`${value.toFixed(2)}% uptime`}
        />
      ))}
    </div>
  );
}

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'sm';
}

export function Button({ variant = 'secondary', size = 'md', className = '', type = 'button', ...rest }: ButtonProps) {
  return <button type={type} className={`btn btn-${variant} btn-${size} ${className}`.trim()} {...rest} />;
}

export function Card({ title, actions, children, className = '', id }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section className={`card ${className}`.trim()} id={id}>
      {(title || actions) && (
        <header className="card-header">
          {title && <h2 className="card-title">{title}</h2>}
          {actions && <div className="card-actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

interface SwitchProps {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description?: string;
}

export function Switch({ checked, onChange, label, description }: SwitchProps) {
  const descId = useId();
  return (
    <div className="switch-row">
      <div className="switch-text">
        <span className="switch-label" id={`${descId}-label`}>{label}</span>
        {description && <span className="switch-desc" id={`${descId}-desc`}>{description}</span>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${descId}-label`}
        aria-describedby={description ? `${descId}-desc` : undefined}
        className={`switch ${checked ? 'switch-on' : ''}`}
        onClick={() => onChange(!checked)}
      >
        <span className="switch-thumb" aria-hidden="true" />
      </button>
    </div>
  );
}

/** Copies text to the clipboard and confirms with a short message. */
export function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Button onClick={handleCopy} aria-label={`Copy ${label}`} variant="secondary">
      {copied ? 'Copied' : 'Copy'}
    </Button>
  );
}

function useDialogBehavior(ref: RefObject<HTMLDivElement>, onClose: () => void) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const node = ref.current;
    const first = node?.querySelector<HTMLElement>('input, select, textarea, button:not([data-close])');
    (first ?? node)?.focus();

    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onCloseRef.current();
      }
    }
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previous?.focus();
    };
  }, [ref]);
}

interface DialogProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  variant?: 'modal' | 'drawer';
}

export function Dialog({ title, onClose, children, footer, variant = 'modal' }: DialogProps) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useDialogBehavior(ref, onClose);

  return (
    <div className={`overlay overlay-${variant}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={ref}
        className={`dialog dialog-${variant}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <header className="dialog-header">
          <h2 id={titleId} className="dialog-title">{title}</h2>
          <Button variant="ghost" size="sm" data-close onClick={onClose} aria-label="Close dialog">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </Button>
        </header>
        <div className="dialog-body">{children}</div>
        {footer && <footer className="dialog-footer">{footer}</footer>}
      </div>
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty-state" role="status">
      <p className="empty-title">{title}</p>
      {children && <p className="empty-body">{children}</p>}
    </div>
  );
}
