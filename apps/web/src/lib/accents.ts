export type AccentKey = 'cobalt' | 'teal' | 'tangerine' | 'marigold';

const uniformStyle = {
  wellBg: 'bg-[var(--tc-subtle)]',
  pillBg: 'bg-[var(--tc-subtle)]',
  pillText: 'text-[var(--tc-muted)]',
  badgeBg: 'bg-[var(--accent-soft)]',
  badgeText: 'text-[var(--accent-ink)]',
  monogramBg: 'bg-[var(--accent-soft)]',
  monogramText: 'text-[var(--tc-ink)]',
} as const;

export function accentForKey(_key: string) {
  return uniformStyle;
}

export function accentKeyAt(_index: number): AccentKey {
  return 'cobalt';
}

export function accentAt(_index: number) {
  return uniformStyle;
}
