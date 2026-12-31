import { XIcon } from '@phosphor-icons/react';
import { type ReactNode, useEffect, useId } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../../lib/utils';

export function Modal({
  open,
  onClose,
  title,
  eyebrow,
  subtitle,
  footer,
  maxWidthClass = 'max-w-lg',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: string;
  subtitle?: string;
  footer?: ReactNode;
  maxWidthClass?: string;
  children: ReactNode;
}) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="presentation"
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-black/50 backdrop-blur-sm animate-in fade-in duration-150 motion-reduce:animate-none"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn(
          'relative z-10 flex max-h-[85vh] w-full flex-col overflow-hidden rounded-3xl border border-[var(--tc-border)] bg-[var(--tc-surface)] shadow-2xl animate-in fade-in zoom-in-95 duration-150 motion-reduce:animate-none',
          maxWidthClass,
        )}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--tc-border)]/70 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            {eyebrow && (
              <p className="text-xs font-semibold text-[var(--accent-ink)]">
                {eyebrow}
              </p>
            )}
            <h2
              id={titleId}
              className="text-lg font-bold tracking-tight text-[var(--tc-ink)] sm:text-xl"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-[var(--tc-muted)]">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--tc-subtle)] text-[var(--tc-muted)] transition-colors hover:text-[var(--tc-ink)]"
          >
            <XIcon className="h-4 w-4" weight="regular" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">
          {children}
        </div>

        {footer && (
          <div className="shrink-0 border-t border-[var(--tc-border)]/70 bg-[var(--tc-surface)] px-5 py-3.5 sm:px-6">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
