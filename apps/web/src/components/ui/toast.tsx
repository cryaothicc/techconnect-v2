import {
  CheckCircleIcon,
  InfoIcon,
  WarningCircleIcon,
  XCircleIcon,
  XIcon,
} from '@phosphor-icons/react';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../../lib/utils';

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

export type ToastItem = {
  id: string;
  variant: ToastVariant;
  message: string;
};

type ToastContextValue = {
  show: (message: string, variant?: ToastVariant) => void;
  info: (message: string) => void;
  success: (message: string) => void;
  warning: (message: string) => void;
  error: (message: string) => void;
  dismiss: (id: string) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

const variantStyles: Record<ToastVariant, string> = {
  info: 'border-[var(--tc-border)] bg-[var(--tc-surface)] text-[var(--tc-ink)]',
  success:
    'border-[#16A34A]/35 bg-[var(--tc-surface)] text-[var(--tc-ink)] dark:border-[#4ADE80]/35',
  warning:
    'border-[#D97706]/40 bg-[#FEF7E6] text-[#92400E] dark:border-[#FBBF24]/35 dark:bg-[#2A2212] dark:text-[#FDE68A]',
  error:
    'border-[#DC2626]/40 bg-[#FEF2F2] text-[#991B1B] dark:border-[#F87171]/35 dark:bg-[#2A1416] dark:text-[#FCA5A5]',
};

const variantIconStyles: Record<ToastVariant, string> = {
  info: 'text-[var(--accent-ink)]',
  success: 'text-[#16A34A] dark:text-[#4ADE80]',
  warning: 'text-[#D97706] dark:text-[#FBBF24]',
  error: 'text-[#DC2626] dark:text-[#F87171]',
};

const variantIcons = {
  info: InfoIcon,
  success: CheckCircleIcon,
  warning: WarningCircleIcon,
  error: XCircleIcon,
} as const;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [mounted, setMounted] = useState(false);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    setMounted(true);
    const activeTimers = timers.current;
    return () => {
      for (const t of activeTimers.values()) clearTimeout(t);
      activeTimers.clear();
    };
  }, []);

  const dismiss = useCallback((id: string) => {
    const existing = timers.current.get(id);
    if (existing) {
      clearTimeout(existing);
      timers.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const show = useCallback(
    (message: string, variant: ToastVariant = 'info') => {
      const trimmed = message.trim();
      if (!trimmed) return;
      const id =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random()}`;
      setToasts((prev) => {
        const deduped = prev.filter((item) => item.message !== trimmed);
        return [...deduped.slice(-2), { id, variant, message: trimmed }];
      });
      const timer = setTimeout(() => {
        timers.current.delete(id);
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 4800);
      timers.current.set(id, timer);
    },
    [],
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      show,
      info: (m) => show(m, 'info'),
      success: (m) => show(m, 'success'),
      warning: (m) => show(m, 'warning'),
      error: (m) => show(m, 'error'),
      dismiss,
    }),
    [show, dismiss],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      {mounted &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="pointer-events-none fixed bottom-20 right-4 z-[60] flex w-[min(360px,calc(100vw-32px))] flex-col items-end gap-2 md:bottom-5 md:right-5">
            {toasts.length > 0 && (
              <div
                role="status"
                aria-live="polite"
                className="flex w-full flex-col gap-2"
              >
                {toasts.map((item) => {
                  const Icon = variantIcons[item.variant];
                  return (
                    <div
                      key={item.id}
                      className={cn(
                        'tc-toast-enter pointer-events-auto flex w-full items-start gap-2.5 rounded-2xl border px-4 py-3 text-xs font-medium shadow-xl backdrop-blur-md',
                        variantStyles[item.variant],
                      )}
                    >
                      <Icon
                        className={cn(
                          'mt-0.5 h-4 w-4 shrink-0',
                          variantIconStyles[item.variant],
                        )}
                        weight="fill"
                      />
                      <span className="min-w-0 flex-1 leading-relaxed">
                        {item.message}
                      </span>
                      <button
                        type="button"
                        aria-label="Dismiss notification"
                        onClick={() => dismiss(item.id)}
                        className="grid h-5 w-5 shrink-0 place-items-center rounded-full opacity-65 transition-opacity duration-200 hover:opacity-100"
                      >
                        <XIcon className="h-3.5 w-3.5" weight="bold" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>,
          document.body,
        )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}
