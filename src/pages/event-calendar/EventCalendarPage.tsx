import {
  Building2,
  Calendar as CalendarIcon,
  CalendarOff,
  ChevronLeft,
  ChevronRight,
  Clock,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from '../../app/RouterContext.tsx';
import {
  fetchEventsApi,
  type EventFilterCategory,
  type EventSummary,
} from '../../modules/events/api.ts';
import { ApiClientError } from '../../shared/api/client.ts';
import {
  AlertBanner,
  Button,
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  LoadingState,
  MetadataRow,
  PageHeader,
  SectionHeader,
} from '../../shared/ui/index.ts';
import {
  buildMonthGrid,
  filterUpcomingApprovedEvents,
  findFirstEventMonth,
  formatDateKeyLabel,
  formatEventTimeRangeUtc,
  formatMonthHeading,
  getEventsForMonth,
  groupEventsByDateKey,
  shiftMonth,
  toUtcDateKey,
  WEEKDAY_LABELS,
} from './calendarUtils.ts';

const CATEGORY_FILTER_OPTIONS: ReadonlyArray<{ value: EventFilterCategory; label: string }> = [
  { value: 'ALL', label: 'All' },
  { value: 'HACKATHON', label: 'Hackathons' },
  { value: 'TECHNICAL', label: 'Technical' },
  { value: 'CULTURAL', label: 'Cultural' },
];

export function EventCalendarPage() {
  const { navigate } = useRouter();
  const todayKey = useMemo(() => toUtcDateKey(new Date()), []);
  const nowRef = useMemo(() => new Date(), []);

  const [selectedCategory, setSelectedCategory] = useState<EventFilterCategory>('ALL');
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorInfo, setErrorInfo] = useState<{ message: string; statusCode: number } | null>(null);

  const [viewYear, setViewYear] = useState<number>(nowRef.getUTCFullYear());
  const [viewMonth, setViewMonth] = useState<number>(nowRef.getUTCMonth());
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const hasAutoPositionedRef = useRef(false);

  const loadCalendar = useCallback(async () => {
    setLoading(true);
    setErrorInfo(null);
    try {
      const result = await fetchEventsApi({
        category: selectedCategory,
        collegeId: 'ALL',
      });
      const upcoming = filterUpcomingApprovedEvents(result.events);
      setEvents(upcoming);

      if (!hasAutoPositionedRef.current) {
        hasAutoPositionedRef.current = true;
        const firstUpcoming = findFirstEventMonth(upcoming);
        if (firstUpcoming) {
          setViewYear(firstUpcoming.year);
          setViewMonth(firstUpcoming.monthIndex);
          setSelectedDateKey(firstUpcoming.dateKey);
        }
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorInfo({ message: err.message, statusCode: err.statusCode });
      } else {
        setErrorInfo({
          message: err instanceof Error ? err.message : 'Unable to load the Event Calendar.',
          statusCode: 0,
        });
      }
    } finally {
      setLoading(false);
    }
  }, [selectedCategory]);

  useEffect(() => {
    void loadCalendar();
  }, [loadCalendar]);

  const eventsByDate = useMemo(() => groupEventsByDateKey(events), [events]);
  const monthGrid = useMemo(
    () => buildMonthGrid(viewYear, viewMonth, eventsByDate),
    [viewYear, viewMonth, eventsByDate],
  );
  const monthEvents = useMemo(
    () => getEventsForMonth(events, viewYear, viewMonth),
    [events, viewYear, viewMonth],
  );
  const selectedDayEvents = useMemo(
    () => eventsByDate.get(selectedDateKey) ?? [],
    [eventsByDate, selectedDateKey],
  );
  const nextUpcomingAnchor = useMemo(() => findFirstEventMonth(events), [events]);

  const hasActiveFilters = selectedCategory !== 'ALL';
  const resetFilters = () => {
    setSelectedCategory('ALL');
  };

  const handleMonthStep = (delta: number) => {
    const next = shiftMonth(viewYear, viewMonth, delta);
    setViewYear(next.year);
    setViewMonth(next.monthIndex);
    setSelectedDateKey(`${next.year}-${String(next.monthIndex + 1).padStart(2, '0')}-01`);
  };

  const handleJumpToUpcoming = () => {
    if (!nextUpcomingAnchor) {
      return;
    }
    setViewYear(nextUpcomingAnchor.year);
    setViewMonth(nextUpcomingAnchor.monthIndex);
    setSelectedDateKey(nextUpcomingAnchor.dateKey);
  };

  const handleSelectDay = (dateKey: string, year: number, monthIndex: number) => {
    setSelectedDateKey(dateKey);
    if (year !== viewYear || monthIndex !== viewMonth) {
      setViewYear(year);
      setViewMonth(monthIndex);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Event Calendar"
        description="View-only calendar of upcoming approved hackathons, technical events, and cultural events at KLE College."
        actions={
          <Button variant="outline" size="sm" onClick={() => navigate('/events')}>
            Browse event list
          </Button>
        }
      />

      {errorInfo && (errorInfo.statusCode === 401 || errorInfo.statusCode === 403) ? (
        <div className="space-y-4">
          <ErrorState title="Sign in required" description={errorInfo.message} />
          <div className="flex flex-wrap justify-center gap-3">
            <Button variant="primary" onClick={() => navigate('/login/student')}>
              Student Sign In
            </Button>
            <Button variant="secondary" onClick={() => navigate('/login/professor')}>
              Professor Sign In
            </Button>
          </div>
        </div>
      ) : (
        <>
          <AlertBanner
            tone="info"
            title="View-only calendar · Mock data preview"
            description="Only upcoming published placeholder fixtures are displayed (times shown in UTC). This calendar is read-only and does not include personal scheduling, attendance, or registration controls."
          />

          {/* Category Filters (shared with Event Discovery) */}
          <Card surface="white" padding="md">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="space-y-2">
                <p className="text-sm font-medium text-kle-navy">Event category</p>
                <div
                  role="group"
                  aria-label="Filter calendar by event category"
                  className="flex flex-wrap gap-2"
                >
                  {CATEGORY_FILTER_OPTIONS.map((option) => {
                    const isActive = selectedCategory === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => setSelectedCategory(option.value)}
                        className={[
                          'min-h-[40px] rounded-lg border px-4 py-2 text-sm font-medium transition-colors duration-150',
                          isActive
                            ? 'border-kle-navy bg-kle-navy text-kle-white'
                            : 'border-kle-border bg-kle-white text-kle-navy hover:bg-kle-light-blue',
                        ].join(' ')}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {hasActiveFilters && (
                <Button
                  variant="outline"
                  size="md"
                  onClick={resetFilters}
                  className="shrink-0 self-start sm:self-auto"
                >
                  Reset
                </Button>
              )}
            </div>
          </Card>

          {loading && <LoadingState label="Loading upcoming events calendar..." />}

          {!loading && errorInfo && (
            <ErrorState
              title="Unable to load calendar"
              description={errorInfo.message}
              onRetry={() => void loadCalendar()}
            />
          )}

          {!loading && !errorInfo && (
            <div className="grid gap-6 xl:grid-cols-3">
              {/* Monthly Calendar Grid */}
              <Card padding="md" className="xl:col-span-2">
                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2">
                    <CalendarIcon className="h-5 w-5 text-kle-navy" aria-hidden="true" />
                    <h2 className="text-lg font-semibold tracking-tight text-kle-navy">
                      {formatMonthHeading(viewYear, viewMonth)}
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {nextUpcomingAnchor &&
                      (nextUpcomingAnchor.year !== viewYear ||
                        nextUpcomingAnchor.monthIndex !== viewMonth) && (
                        <Button variant="outline" size="sm" onClick={handleJumpToUpcoming}>
                          Next upcoming ({formatMonthHeading(nextUpcomingAnchor.year, nextUpcomingAnchor.monthIndex)})
                        </Button>
                      )}
                    <button
                      type="button"
                      aria-label="Previous month"
                      onClick={() => handleMonthStep(-1)}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-kle-border bg-kle-white text-kle-navy transition-colors hover:bg-kle-light-blue"
                    >
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next month"
                      onClick={() => handleMonthStep(1)}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-kle-border bg-kle-white text-kle-navy transition-colors hover:bg-kle-light-blue"
                    >
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Weekday Header */}
                <div
                  className="grid grid-cols-7 gap-1 border-b border-kle-border-subtle pb-2 text-center text-xs font-semibold uppercase tracking-wide text-kle-muted"
                  aria-hidden="true"
                >
                  {WEEKDAY_LABELS.map((day) => (
                    <div key={day} className="py-1">
                      {day}
                    </div>
                  ))}
                </div>

                {/* Calendar Days Grid */}
                <div
                  role="group"
                  aria-label={`Calendar days for ${formatMonthHeading(viewYear, viewMonth)}`}
                  className="mt-2 grid grid-cols-7 gap-1"
                >
                  {monthGrid.map((cell) => {
                    const isSelected = cell.dateKey === selectedDateKey;
                    const isToday = cell.dateKey === todayKey;
                    const count = cell.events.length;
                    const dayLabel = `${formatDateKeyLabel(cell.dateKey)}${
                      count === 0
                        ? ', no upcoming events'
                        : `, ${count} upcoming ${count === 1 ? 'event' : 'events'}`
                    }`;

                    return (
                      <button
                        key={cell.dateKey}
                        type="button"
                        aria-label={dayLabel}
                        aria-pressed={isSelected}
                        aria-current={isToday ? 'date' : undefined}
                        onClick={() =>
                          handleSelectDay(cell.dateKey, cell.year, cell.monthIndex)
                        }
                        className={[
                          'flex min-h-[62px] flex-col items-start justify-between rounded-lg border p-1.5 text-left transition-colors duration-150 sm:min-h-[82px] sm:p-2',
                          isSelected
                            ? 'border-kle-navy bg-kle-navy text-kle-white'
                            : cell.inCurrentMonth
                              ? 'border-kle-border-subtle bg-kle-white text-kle-slate hover:border-kle-navy/50 hover:bg-kle-light-blue/50'
                              : 'border-transparent bg-kle-soft-grey/50 text-kle-muted hover:border-kle-border hover:bg-kle-soft-grey',
                        ].join(' ')}
                      >
                        <span
                          className={[
                            'text-xs font-semibold tabular-nums sm:text-sm',
                            isSelected
                              ? 'text-kle-white'
                              : isToday
                                ? 'text-kle-navy underline decoration-kle-orange decoration-2 underline-offset-4'
                                : cell.inCurrentMonth
                                  ? 'text-kle-navy'
                                  : 'text-kle-muted',
                          ].join(' ')}
                        >
                          {cell.dayOfMonth}
                        </span>

                        {count > 0 && (
                          <div className="w-full space-y-0.5">
                            <span
                              className={[
                                'block truncate text-[11px] font-medium tabular-nums sm:hidden',
                                isSelected ? 'text-kle-light-blue' : 'text-kle-navy',
                              ].join(' ')}
                            >
                              {count} {count === 1 ? 'evt' : 'evts'}
                            </span>
                            <div className="hidden space-y-0.5 sm:block">
                              {cell.events.slice(0, 2).map((evt) => (
                                <span
                                  key={evt.eventId}
                                  className={[
                                    'block truncate rounded px-1 py-0.5 text-[11px] font-medium',
                                    isSelected
                                      ? 'bg-kle-white/20 text-kle-white'
                                      : 'bg-kle-light-blue text-kle-navy',
                                  ].join(' ')}
                                >
                                  {evt.title}
                                </span>
                              ))}
                              {count > 2 && (
                                <span
                                  className={[
                                    'block text-[10px] font-medium tabular-nums',
                                    isSelected ? 'text-kle-light-blue' : 'text-kle-muted',
                                  ].join(' ')}
                                >
                                  +{count - 2} more
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>

                {monthEvents.length === 0 && (
                  <div className="mt-5 flex flex-col items-start gap-2 rounded-lg border border-dashed border-kle-border bg-kle-soft-grey/50 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-2.5 text-sm text-kle-slate">
                      <CalendarOff
                        className="mt-0.5 h-4 w-4 shrink-0 text-kle-muted"
                        aria-hidden="true"
                      />
                      <p>
                        No upcoming approved events are scheduled in{' '}
                        <span className="font-semibold text-kle-navy">
                          {formatMonthHeading(viewYear, viewMonth)}
                        </span>
                        {hasActiveFilters ? ' for the selected category filter.' : '.'}
                      </p>
                    </div>
                    {nextUpcomingAnchor ? (
                      <Button variant="secondary" size="sm" onClick={handleJumpToUpcoming}>
                        Go to {formatMonthHeading(nextUpcomingAnchor.year, nextUpcomingAnchor.monthIndex)}
                      </Button>
                    ) : hasActiveFilters ? (
                      <Button variant="secondary" size="sm" onClick={resetFilters}>
                        Reset filters
                      </Button>
                    ) : null}
                  </div>
                )}
              </Card>

              {/* Selected Day Panel */}
              <section aria-label="Selected day events" className="space-y-4">
                <SectionHeader
                  title={formatDateKeyLabel(selectedDateKey)}
                  description={
                    selectedDayEvents.length === 0
                      ? 'No events on this date'
                      : `${selectedDayEvents.length} upcoming approved ${
                          selectedDayEvents.length === 1 ? 'event' : 'events'
                        }`
                  }
                />

                {selectedDayEvents.length === 0 ? (
                  <EmptyState
                    title="No events scheduled"
                    description="There are no upcoming approved events on this day matching your current filters. Select another highlighted date or browse the event list."
                    action={
                      nextUpcomingAnchor && nextUpcomingAnchor.dateKey !== selectedDateKey ? (
                        <Button variant="secondary" size="sm" onClick={handleJumpToUpcoming}>
                          Jump to next upcoming event
                        </Button>
                      ) : hasActiveFilters ? (
                        <Button variant="secondary" size="sm" onClick={resetFilters}>
                          Clear filters
                        </Button>
                      ) : undefined
                    }
                  />
                ) : (
                  <div className="space-y-3">
                    {selectedDayEvents.map((event) => (
                      <Card key={event.eventId} padding="md" interactive>
                        <CardHeader className="mb-3">
                          <MetadataRow
                            items={[
                              event.displayCategoryLabel,
                              event.eventType,
                              event.isSyntheticSample ? 'Sample data' : '',
                            ]}
                          />
                          <CardTitle as="h3">{event.title}</CardTitle>
                          <CardDescription className="space-y-1">
                            <span className="flex items-center gap-1.5 text-xs text-kle-slate">
                              <Clock className="h-3.5 w-3.5 shrink-0 text-kle-navy" aria-hidden="true" />
                              <span className="tabular-nums">
                                {formatEventTimeRangeUtc(event.startAt, event.endAt)}
                              </span>
                            </span>
                            <span className="flex items-center gap-1.5 text-xs text-kle-slate">
                              <Building2
                                className="h-3.5 w-3.5 shrink-0 text-kle-navy"
                                aria-hidden="true"
                              />
                              <span>{event.hostCollegeName}</span>
                            </span>
                          </CardDescription>
                        </CardHeader>
                        <CardFooter>
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() =>
                              navigate(`/events/${encodeURIComponent(event.eventId)}`)
                            }
                          >
                            View Details
                          </Button>
                        </CardFooter>
                      </Card>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* Month Chronological Summary (especially helpful on mobile & scanning) */}
          {!loading && !errorInfo && monthEvents.length > 0 && (
            <section aria-label="Upcoming events this month" className="space-y-4">
              <SectionHeader
                title={`All upcoming events in ${formatMonthHeading(viewYear, viewMonth)}`}
                description="Chronological view of events matching your selected category filter."
              />
              <div className="grid gap-3 md:grid-cols-2">
                {monthEvents.map((event) => (
                  <Card key={`list-${event.eventId}`} padding="md" interactive>
                    <CardHeader className="mb-2">
                      <MetadataRow
                        items={[
                          event.displayCategoryLabel,
                          event.hostCollegeName,
                          event.isSyntheticSample ? 'Sample data' : '',
                        ]}
                      />
                      <CardTitle as="h3">{event.title}</CardTitle>
                      <CardDescription className="tabular-nums">
                        {formatDateKeyLabel(toUtcDateKey(new Date(event.startAt)))} ·{' '}
                        {formatEventTimeRangeUtc(event.startAt, event.endAt)}
                      </CardDescription>
                    </CardHeader>
                    <CardFooter>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => navigate(`/events/${encodeURIComponent(event.eventId)}`)}
                      >
                        View Details
                      </Button>
                    </CardFooter>
                  </Card>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
