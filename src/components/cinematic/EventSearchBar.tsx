import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { EventCollegeOption, EventFilterCategory } from '../../modules/events/api.ts';

export const EVENT_CATEGORY_OPTIONS: ReadonlyArray<{ value: EventFilterCategory; label: string }> = [
  { value: 'ALL', label: 'All categories' },
  { value: 'HACKATHON', label: 'Hackathons' },
  { value: 'TECHNICAL', label: 'Technical' },
  { value: 'CULTURAL', label: 'Cultural' },
];

export interface EventSearchBarProps {
  search: string;
  category: EventFilterCategory;
  collegeId?: string;
  date: string;
  colleges?: readonly EventCollegeOption[];
  onSearchChange: (value: string) => void;
  onCategoryChange: (value: EventFilterCategory) => void;
  onCollegeChange?: (value: string) => void;
  onDateChange: (value: string) => void;
  onReset?: () => void;
  submitLabel?: string;
  onSubmit?: () => void;
  elevated?: boolean;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;

function formatReadableDate(iso: string): string {
  if (!iso) {
    return 'Any date';
  }
  const parsed = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return 'Any date';
  }
  return parsed.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Floating editorial event discovery bar with rounded frosted-white surface,
 * active raised tiles, working category dropdown popover, and custom calendar popover.
 * Strictly single-college (no branch/college selector).
 */
export function EventSearchBar({
  search,
  category,
  date,
  onSearchChange,
  onCategoryChange,
  onDateChange,
  onReset,
  submitLabel = 'Find events',
  onSubmit,
  elevated = false,
}: EventSearchBarProps) {
  const [openPopover, setOpenPopover] = useState<'category' | 'date' | null>(null);
  const [focusedField, setFocusedField] = useState<'search' | 'category' | 'date' | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const initialViewMonth = useMemo(() => {
    if (date) {
      const parsed = new Date(`${date}T00:00:00`);
      if (!Number.isNaN(parsed.getTime())) {
        return new Date(parsed.getFullYear(), parsed.getMonth(), 1);
      }
    }
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  }, [date]);

  const [viewMonth, setViewMonth] = useState<Date>(initialViewMonth);

  useEffect(() => {
    if (!openPopover) {
      return;
    }
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpenPopover(null);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenPopover(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [openPopover]);

  const calendarDays = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<Date | null> = [];
    for (let i = 0; i < firstWeekday; i += 1) {
      cells.push(null);
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push(new Date(year, month, d));
    }
    return cells;
  }, [viewMonth]);

  const activeCategoryLabel =
    EVENT_CATEGORY_OPTIONS.find((opt) => opt.value === category)?.label ?? 'All categories';
  const hasActiveFilters = search.trim() !== '' || category !== 'ALL' || date.trim() !== '';

  return (
    <div
      ref={containerRef}
      role="search"
      aria-label="Search campus events"
      className={[
        'relative rounded-[26px] border border-white/80 bg-white/95 p-2.5 backdrop-blur-md transition-shadow duration-300 sm:p-3',
        elevated
          ? 'shadow-[0_24px_60px_-18px_rgba(16,42,86,0.28),0_2px_10px_rgba(16,42,86,0.06)]'
          : 'border-kle-border-subtle shadow-sm',
      ].join(' ')}
    >
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_auto] lg:items-center">
        {/* Field 1: Search keyword */}
        <label
          className={[
            'flex min-h-[64px] cursor-text flex-col justify-center rounded-[18px] px-4 py-2 transition-all duration-200 sm:col-span-2 lg:col-span-1',
            focusedField === 'search'
              ? 'bg-white shadow-[0_10px_28px_-12px_rgba(16,42,86,0.25)] ring-1 ring-kle-navy/15'
              : 'hover:bg-kle-soft-grey/80',
          ].join(' ')}
        >
          <span className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.06em] uppercase text-kle-navy/70">
            <Search className="h-3.5 w-3.5 text-kle-orange" aria-hidden="true" />
            Search events
          </span>
          <input
            type="text"
            value={search}
            onFocus={() => {
              setFocusedField('search');
              setOpenPopover(null);
            }}
            onBlur={() => setFocusedField(null)}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && onSubmit) {
                onSubmit();
              }
            }}
            placeholder="Title, topic, or venue..."
            className="mt-0.5 w-full bg-transparent text-[0.95rem] font-semibold text-kle-navy placeholder:font-normal placeholder:text-kle-muted/75 focus:outline-none"
          />
        </label>

        {/* Field 2: Category popover */}
        <div className="relative">
          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={openPopover === 'category'}
            onClick={() => {
              setOpenPopover((prev) => (prev === 'category' ? null : 'category'));
              setFocusedField('category');
            }}
            className={[
              'flex min-h-[64px] w-full flex-col justify-center rounded-[18px] px-4 py-2 text-left transition-all duration-200',
              openPopover === 'category'
                ? 'bg-white shadow-[0_10px_28px_-12px_rgba(16,42,86,0.25)] ring-1 ring-kle-navy/15'
                : 'hover:bg-kle-soft-grey/80',
            ].join(' ')}
          >
            <span className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.06em] uppercase text-kle-navy/70">
              <Sparkles className="h-3.5 w-3.5 text-kle-orange" aria-hidden="true" />
              Category
            </span>
            <span className="mt-0.5 flex items-center justify-between gap-2 text-[0.95rem] font-semibold text-kle-navy">
              <span className="truncate">{activeCategoryLabel}</span>
              <ChevronDown
                className={[
                  'h-4 w-4 shrink-0 text-kle-muted transition-transform duration-200',
                  openPopover === 'category' ? 'rotate-180' : '',
                ].join(' ')}
                aria-hidden="true"
              />
            </span>
          </button>

          {openPopover === 'category' && (
            <div
              role="listbox"
              aria-label="Choose event category"
              className="absolute left-0 right-0 top-[calc(100%+10px)] z-30 min-w-[210px] rounded-2xl border border-kle-border-subtle bg-white p-1.5 shadow-[0_20px_50px_-14px_rgba(16,42,86,0.28)]"
            >
              {EVENT_CATEGORY_OPTIONS.map((opt) => {
                const selected = opt.value === category;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => {
                      onCategoryChange(opt.value);
                      setOpenPopover(null);
                    }}
                    className={[
                      'flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition-colors',
                      selected
                        ? 'bg-kle-navy text-white'
                        : 'text-kle-slate hover:bg-kle-light-blue hover:text-kle-navy',
                    ].join(' ')}
                  >
                    <span>{opt.label}</span>
                    {selected && <span className="text-xs text-orange-300">Active</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Field 3: Custom Date Picker popover */}
        <div className="relative">
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={openPopover === 'date'}
            onClick={() => {
              setOpenPopover((prev) => (prev === 'date' ? null : 'date'));
              setFocusedField('date');
            }}
            className={[
              'flex min-h-[64px] w-full flex-col justify-center rounded-[18px] px-4 py-2 text-left transition-all duration-200',
              openPopover === 'date'
                ? 'bg-white shadow-[0_10px_28px_-12px_rgba(16,42,86,0.25)] ring-1 ring-kle-navy/15'
                : 'hover:bg-kle-soft-grey/80',
            ].join(' ')}
          >
            <span className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.06em] uppercase text-kle-navy/70">
              <CalendarDays className="h-3.5 w-3.5 text-kle-orange" aria-hidden="true" />
              Event date
            </span>
            <span className="mt-0.5 flex items-center justify-between gap-2 text-[0.95rem] font-semibold text-kle-navy tabular-nums">
              <span className={date ? 'text-kle-navy' : 'font-normal text-kle-muted/85'}>
                {formatReadableDate(date)}
              </span>
              {date && (
                <span
                  role="button"
                  tabIndex={0}
                  aria-label="Clear selected date"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDateChange('');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.stopPropagation();
                      e.preventDefault();
                      onDateChange('');
                    }
                  }}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-full text-kle-muted hover:bg-kle-soft-grey hover:text-kle-navy"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              )}
            </span>
          </button>

          {openPopover === 'date' && (
            <div
              role="dialog"
              aria-label="Choose event date"
              className="absolute right-0 top-[calc(100%+10px)] z-30 w-[290px] max-w-[calc(100vw-2rem)] rounded-2xl border border-kle-border-subtle bg-white p-4 shadow-[0_20px_50px_-14px_rgba(16,42,86,0.28)]"
            >
              <div className="mb-3 flex items-center justify-between">
                <button
                  type="button"
                  aria-label="Previous month"
                  onClick={() =>
                    setViewMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))
                  }
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-kle-navy hover:bg-kle-light-blue"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <span className="text-sm font-bold text-kle-navy">
                  {viewMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
                </span>
                <button
                  type="button"
                  aria-label="Next month"
                  onClick={() =>
                    setViewMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))
                  }
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-kle-navy hover:bg-kle-light-blue"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-semibold text-kle-muted">
                {WEEKDAYS.map((day) => (
                  <span key={day} className="py-1">
                    {day}
                  </span>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {calendarDays.map((cell, idx) => {
                  if (!cell) {
                    return <span key={`empty-${idx}`} />;
                  }
                  const iso = toIsoDate(cell);
                  const isSelected = iso === date;
                  const isToday = iso === toIsoDate(new Date());
                  return (
                    <button
                      key={iso}
                      type="button"
                      onClick={() => {
                        onDateChange(iso);
                        setOpenPopover(null);
                      }}
                      className={[
                        'inline-flex h-9 w-9 items-center justify-center rounded-full text-xs font-semibold tabular-nums transition-colors',
                        isSelected
                          ? 'bg-kle-orange text-kle-navy shadow-sm'
                          : isToday
                            ? 'bg-kle-light-blue text-kle-navy ring-1 ring-kle-navy/20 hover:bg-kle-navy hover:text-white'
                            : 'text-kle-slate hover:bg-kle-light-blue hover:text-kle-navy',
                      ].join(' ')}
                    >
                      {cell.getDate()}
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-kle-border-subtle pt-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onDateChange(toIsoDate(new Date()));
                    setOpenPopover(null);
                  }}
                  className="text-xs font-semibold text-kle-navy hover:text-kle-orange-text"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDateChange('');
                    setOpenPopover(null);
                  }}
                  className="text-xs font-semibold text-kle-muted hover:text-kle-navy"
                >
                  Any date
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Field 4: Actions */}
        <div className="flex items-center justify-end gap-2 px-1 sm:col-span-2 lg:col-span-1">
          {hasActiveFilters && onReset && (
            <button
              type="button"
              onClick={onReset}
              aria-label="Reset search filters"
              className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-kle-border-subtle bg-white text-kle-navy transition-colors hover:bg-kle-soft-grey"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
          {onSubmit && (
            <button
              type="button"
              onClick={onSubmit}
              className="inline-flex h-[54px] flex-1 items-center justify-center gap-2 rounded-full bg-kle-orange px-6 text-sm font-bold text-[#0B1E3E] shadow-[0_12px_26px_-10px_rgba(249,115,22,0.75)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#fb923c] lg:flex-none lg:px-7 whitespace-nowrap"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              <span>{submitLabel}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
