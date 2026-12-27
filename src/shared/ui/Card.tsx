import type { HTMLAttributes, ReactNode } from 'react';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  surface?: 'white' | 'lightBlue' | 'softGrey';
  padding?: 'none' | 'sm' | 'md' | 'lg';
  interactive?: boolean;
  children: ReactNode;
}

const SURFACE_CLASSES = {
  white: 'bg-kle-white border-kle-border-subtle',
  lightBlue: 'bg-kle-light-blue border-blue-200',
  softGrey: 'bg-kle-soft-grey border-kle-border',
} as const;

const PADDING_CLASSES = {
  none: 'p-0',
  sm: 'p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-8',
} as const;

export function Card({
  surface = 'white',
  padding = 'md',
  interactive = false,
  className = '',
  children,
  ...rest
}: CardProps) {
  return (
    <div
      className={[
        'rounded-xl border shadow-xs',
        SURFACE_CLASSES[surface],
        PADDING_CLASSES[padding],
        interactive
          ? 'transition-colors duration-150 hover:border-kle-navy/40 hover:bg-kle-light-blue/50'
          : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  className = '',
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return <div className={`mb-3 space-y-1 ${className}`}>{children}</div>;
}

export function CardTitle({
  as: Tag = 'h3',
  className = '',
  children,
}: {
  as?: 'h2' | 'h3' | 'h4';
  className?: string;
  children: ReactNode;
}) {
  const sizeClass = Tag === 'h2' ? 'text-xl' : Tag === 'h3' ? 'text-base sm:text-lg' : 'text-sm';
  return (
    <Tag className={`font-semibold tracking-tight text-kle-navy ${sizeClass} ${className}`}>
      {children}
    </Tag>
  );
}

export function CardDescription({
  className = '',
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return <p className={`text-sm leading-relaxed text-kle-muted ${className}`}>{children}</p>;
}

export function CardFooter({
  className = '',
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`mt-4 flex flex-wrap items-center gap-3 border-t border-kle-border-subtle pt-4 ${className}`}
    >
      {children}
    </div>
  );
}

/**
 * Clean unboxed metadata row using typographic separators (no static pill capsules).
 */
export function MetadataRow({
  items,
  className = '',
}: {
  items: readonly string[];
  className?: string;
}) {
  const visible = items.filter((item) => item.trim().length > 0);
  if (visible.length === 0) {
    return null;
  }

  return (
    <div
      className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-kle-muted ${className}`}
    >
      {visible.map((item, idx) => (
        <span key={`${item}-${idx}`} className="inline-flex items-center gap-2">
          {idx > 0 && <span aria-hidden="true">·</span>}
          <span>{item}</span>
        </span>
      ))}
    </div>
  );
}
