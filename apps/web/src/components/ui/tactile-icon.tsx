import type { Icon } from '@phosphor-icons/react';

export type TactileAccent = 'cobalt' | 'neutral' | 'glass';

type TactileIconProps = {
  icon: Icon;
  accent?: TactileAccent;
  size?: 'xs' | 'sm' | 'md';
  shape?: 'square' | 'orb';
  interactive?: boolean;
  className?: string;
};

const sizeMap = {
  xs: {
    box: 'h-7 w-7 sm:h-8 sm:w-8',
    radiusSquare: 'rounded-lg',
    glyph: 'h-4 w-4',
  },
  sm: {
    box: 'h-9 w-9',
    radiusSquare: 'rounded-xl',
    glyph: 'h-[18px] w-[18px]',
  },
  md: {
    box: 'h-10 w-10',
    radiusSquare: 'rounded-xl',
    glyph: 'h-5 w-5',
  },
} as const;

const accentClassMap: Record<TactileAccent, string> = {
  cobalt: 'tc-tile-cobalt',
  neutral: 'tc-tile-neutral',
  glass: 'tc-tile-glass',
};

export function TactileIcon({
  icon: IconComponent,
  accent = 'neutral',
  size = 'md',
  shape = 'square',
  interactive = false,
  className = '',
}: TactileIconProps) {
  const s = sizeMap[size];
  const radius = shape === 'orb' ? 'rounded-full' : s.radiusSquare;
  const interactiveCls = interactive
    ? 'transition-transform duration-[var(--dur-fast)] [transition-timing-function:var(--ease-ui)] group-hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-y-0'
    : '';

  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center ${s.box} ${radius} ${accentClassMap[accent]} ${interactiveCls} ${className}`}
    >
      <IconComponent className={s.glyph} weight="duotone" />
    </span>
  );
}
