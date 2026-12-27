import type { ReactNode } from 'react';

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4 rounded-xl border border-kle-border-subtle bg-kle-white p-5 shadow-xs sm:flex-row sm:items-start sm:justify-between sm:p-6">
      <div className="min-w-0 max-w-2xl">
        <h1 className="text-2xl font-bold tracking-tight text-kle-navy sm:text-[1.75rem]">
          {title}
        </h1>
        {description && <p className="mt-1.5 text-sm leading-relaxed text-kle-muted">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2.5">{actions}</div>}
    </header>
  );
}

export function SectionHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-kle-navy sm:text-xl">{title}</h2>
        {description && <p className="mt-1 text-sm text-kle-muted">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function ResponsiveGrid({
  columns = 2,
  children,
  className = '',
}: {
  columns?: 2 | 3 | 4;
  children: ReactNode;
  className?: string;
}) {
  const columnClasses = {
    2: 'grid-cols-1 md:grid-cols-2',
    3: 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3',
    4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
  } as const;

  return <div className={`grid gap-4 sm:gap-5 ${columnClasses[columns]} ${className}`}>{children}</div>;
}
