import { CaretDownIcon, CheckIcon } from '@phosphor-icons/react';
import { useEffect, useId, useRef, useState } from 'react';
import { cn } from '../../lib/utils';

export interface SelectOption {
  value: string;
  label: string;
}

export function SelectMenu({
  label,
  srOnlyLabel = false,
  name,
  value,
  defaultValue,
  onValueChange,
  options,
  placeholder = 'Select…',
  required,
  className,
  triggerClassName,
  ariaLabel,
}: {
  label?: string;
  srOnlyLabel?: boolean;
  name?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (next: string) => void;
  options: readonly SelectOption[];
  placeholder?: string;
  required?: boolean;
  className?: string;
  triggerClassName?: string;
  ariaLabel?: string;
}) {
  const isControlled = value !== undefined;
  const [internalValue, setInternalValue] = useState(
    defaultValue ?? options[0]?.value ?? '',
  );
  const currentValue = isControlled ? value : internalValue;
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  function selectValue(next: string) {
    if (!isControlled) setInternalValue(next);
    onValueChange?.(next);
    setOpen(false);
  }

  const activeOption = options.find((o) => o.value === currentValue);
  const displayLabel = activeOption?.label ?? placeholder;

  return (
    <div ref={rootRef} className={cn('relative min-w-0', className)}>
      <label
        className={
          srOnlyLabel
            ? 'sr-only'
            : 'mb-1.5 block text-xs font-semibold text-[var(--tc-muted)]'
        }
      >
        {label ?? ariaLabel}
        <select
          name={name}
          required={required}
          aria-label={ariaLabel}
          tabIndex={-1}
          value={currentValue}
          onChange={(e) => selectValue(e.target.value)}
          className="sr-only"
        >
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </label>

      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'flex h-10 w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-[var(--tc-border)]/80 bg-[var(--tc-subtle)] pl-3.5 pr-3 text-left text-sm text-[var(--tc-ink)] transition-colors duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)] hover:border-[var(--accent)]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/40',
          triggerClassName,
        )}
      >
        <span className="truncate">{displayLabel}</span>
        <CaretDownIcon
          className={cn(
            'h-3.5 w-3.5 shrink-0 text-[var(--tc-faint)] transition-transform duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)]',
            open ? 'rotate-180' : '',
          )}
          weight="bold"
        />
      </button>

      {open && (
        <div
          id={listId}
          role="listbox"
          className="tc-dropdown-enter absolute left-0 top-full z-40 mt-1.5 max-h-60 w-full min-w-[180px] origin-top overflow-y-auto rounded-2xl border border-[var(--tc-border)] bg-[var(--tc-surface)] p-1.5 shadow-xl"
        >
          {options.map((opt) => {
            const selected = opt.value === currentValue;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => selectValue(opt.value)}
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm transition-colors',
                  selected
                    ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-ink)]'
                    : 'text-[var(--tc-ink)] hover:bg-[var(--tc-subtle)]',
                )}
              >
                <span className="truncate">{opt.label}</span>
                {selected && (
                  <CheckIcon className="h-3.5 w-3.5 shrink-0" weight="bold" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
