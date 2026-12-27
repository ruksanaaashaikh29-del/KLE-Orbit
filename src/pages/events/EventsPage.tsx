import {
  Building2,
  CalendarClock,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from '../../app/RouterContext.tsx';
import { EventSearchBar } from '../../components/cinematic/EventSearchBar.tsx';
import { FeaturedEventCard } from '../../components/cinematic/FeaturedEventCard.tsx';
import { RevealOnScroll } from '../../components/cinematic/RevealOnScroll.tsx';
import { navigateWithViewTransition } from '../../components/cinematic/viewTransition.ts';
import {
  fetchEventsApi,
  type EventCollegeOption,
  type EventFilterCategory,
  type EventSummary,
} from '../../modules/events/api.ts';
import { ApiClientError } from '../../shared/api/client.ts';
import {
  AlertBanner,
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
} from '../../shared/ui/index.ts';

const CATEGORY_FILTER_OPTIONS: ReadonlyArray<{ value: EventFilterCategory; label: string }> = [
  { value: 'ALL', label: 'All' },
  { value: 'HACKATHON', label: 'Hackathons' },
  { value: 'TECHNICAL', label: 'Technical' },
  { value: 'CULTURAL', label: 'Cultural' },
];

function formatDateTimeRange(startAt: string, endAt: string | null): string {
  const start = new Date(startAt);
  if (Number.isNaN(start.getTime())) {
    return 'Date & time TBD';
  }
  const datePart = start.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const startTime = start.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
  if (!endAt) {
    return `${datePart} · ${startTime}`;
  }
  const end = new Date(endAt);
  if (Number.isNaN(end.getTime())) {
    return `${datePart} · ${startTime}`;
  }
  const sameDay = start.toDateString() === end.toDateString();
  const endTime = end.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
  if (sameDay) {
    return `${datePart} · ${startTime} – ${endTime}`;
  }
  const endDatePart = end.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return `${datePart}, ${startTime} – ${endDatePart}, ${endTime}`;
}

function matchesEventDate(event: EventSummary, selectedDate: string): boolean {
  if (!selectedDate.trim()) {
    return true;
  }
  const target = new Date(`${selectedDate}T00:00:00`);
  if (Number.isNaN(target.getTime())) {
    return true;
  }
  const dayStart = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  const dayEnd = dayStart + 86_400_000 - 1;
  const startMs = new Date(event.startAt).getTime();
  const endMs = event.endAt ? new Date(event.endAt).getTime() : startMs;
  if (Number.isNaN(startMs)) {
    return false;
  }
  return startMs <= dayEnd && endMs >= dayStart;
}

export function EventsPage() {
  const { navigate } = useRouter();
  const [selectedCategory, setSelectedCategory] = useState<EventFilterCategory>('ALL');
  const [selectedCollegeId, setSelectedCollegeId] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDate, setSelectedDate] = useState('');
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [colleges, setColleges] = useState<EventCollegeOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorInfo, setErrorInfo] = useState<{ message: string; statusCode: number } | null>(null);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setErrorInfo(null);
    try {
      const result = await fetchEventsApi({
        category: selectedCategory,
        collegeId: selectedCollegeId,
      });
      setEvents(result.events);
      setColleges(result.colleges);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorInfo({ message: err.message, statusCode: err.statusCode });
      } else {
        setErrorInfo({
          message: err instanceof Error ? err.message : 'Unable to load published events.',
          statusCode: 0,
        });
      }
    } finally {
      setLoading(false);
    }
  }, [selectedCategory, selectedCollegeId]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events.filter((event) => {
      if (!matchesEventDate(event, selectedDate)) {
        return false;
      }
      if (q) {
        const haystack = [
          event.title,
          event.eventType,
          event.displayCategoryLabel,
          event.hostCollegeName,
          event.venue ?? '',
          event.eligibilityText,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [events, searchQuery, selectedDate]);

  const hasActiveFilters =
    selectedCategory !== 'ALL' ||
    selectedCollegeId !== 'ALL' ||
    searchQuery.trim() !== '' ||
    selectedDate.trim() !== '';

  const resetFilters = () => {
    setSelectedCategory('ALL');
    setSelectedCollegeId('ALL');
    setSearchQuery('');
    setSelectedDate('');
  };

  const openEventDetails = (eventId: string) => {
    navigateWithViewTransition(() => navigate(`/events/${encodeURIComponent(eventId)}`));
  };

  return (
    <div className="space-y-6">
      {/* Compact cinematic banner header */}
      <section className="relative overflow-hidden rounded-2xl bg-[radial-gradient(ellipse_at_85%_20%,rgba(249,115,22,0.40),transparent_48%),linear-gradient(135deg,#0B1E3E_0%,#102A56_55%,#1E3A6E_100%)] px-6 py-8 text-kle-white shadow-xs sm:px-8 sm:py-10">
        <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-semibold uppercase tracking-widest text-orange-200">
              Approved campus listings
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-kle-white sm:text-4xl">
              Campus Events
            </h1>
            <p className="text-sm leading-relaxed text-slate-200 sm:text-base">
              Discover approved hackathons, technical events, and cultural events hosted at KLE College.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="shrink-0 self-start border-white/40 bg-white/10 text-kle-white hover:border-white hover:bg-white/20 sm:self-auto"
            onClick={() => navigate('/placements')}
          >
            View placements separately
          </Button>
        </div>
      </section>

      {errorInfo && (errorInfo.statusCode === 401 || errorInfo.statusCode === 403) ? (
        <div className="space-y-4">
          <ErrorState
            title="Sign in required"
            description={errorInfo.message}
          />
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
            title="Mock data preview"
            description="Only published placeholder fixtures are displayed here. Official KLE event submissions and posters will replace them once approved. Unapproved or draft events are never shown to students."
          />

          {/* 4-field search strip + quick category pills */}
          <div className="space-y-3">
            <EventSearchBar
              search={searchQuery}
              category={selectedCategory}
              collegeId={selectedCollegeId}
              date={selectedDate}
              colleges={colleges}
              onSearchChange={setSearchQuery}
              onCategoryChange={setSelectedCategory}
              onCollegeChange={setSelectedCollegeId}
              onDateChange={setSelectedDate}
              onReset={resetFilters}
              elevated
            />

            <div
              role="group"
              aria-label="Filter events by category"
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
                      'min-h-[38px] rounded-lg border px-4 py-1.5 text-sm font-medium transition-colors duration-150',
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

          {loading && <LoadingState label="Loading approved events..." />}

          {!loading && errorInfo && (
            <ErrorState
              title="Unable to load events"
              description={errorInfo.message}
              onRetry={() => void loadEvents()}
            />
          )}

          {!loading && !errorInfo && filteredEvents.length === 0 && (
            <EmptyState
              title={hasActiveFilters ? 'No matching events found' : 'No published events available'}
              description={
                hasActiveFilters
                  ? 'No approved events match the selected search, date, and category filters. Try resetting your filters.'
                  : 'Approved campus events hosted at KLE College will appear here once published.'
              }
              action={
                hasActiveFilters ? (
                  <Button variant="secondary" size="sm" onClick={resetFilters}>
                    Show all approved events
                  </Button>
                ) : undefined
              }
            />
          )}

          {!loading && !errorInfo && filteredEvents.length > 0 && (
            <section aria-label="Approved campus events" className="space-y-4">
              <p className="text-sm text-kle-muted tabular-nums">
                Showing {filteredEvents.length} approved{' '}
                {filteredEvents.length === 1 ? 'event' : 'events'}
                {selectedCategory === 'ALL'
                  ? ' across Hackathons, Technical, and Cultural categories'
                  : ` in ${CATEGORY_FILTER_OPTIONS.find((c) => c.value === selectedCategory)?.label ?? selectedCategory}`}
                .
              </p>

              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {filteredEvents.map((event, idx) => (
                  <RevealOnScroll key={event.eventId} delayMs={idx * 55}>
                    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-kle-border-subtle bg-kle-white shadow-xs transition-shadow duration-200 hover:shadow-md">
                      <FeaturedEventCard
                        event={event}
                        onOpen={openEventDetails}
                        aspect="landscape"
                      />

                      <dl className="flex flex-1 flex-col gap-2.5 p-4 text-xs text-kle-slate sm:p-5 sm:text-sm">
                        <div className="flex items-start gap-2.5">
                          <Building2
                            className="mt-0.5 h-4 w-4 shrink-0 text-kle-navy"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <dt className="text-[11px] font-medium text-kle-muted">
                              Organising college
                            </dt>
                            <dd className="truncate font-medium text-kle-navy">
                              {event.hostCollegeName}
                            </dd>
                          </div>
                        </div>

                        <div className="flex items-start gap-2.5">
                          <CalendarClock
                            className="mt-0.5 h-4 w-4 shrink-0 text-kle-navy"
                            aria-hidden="true"
                          />
                          <div>
                            <dt className="text-[11px] font-medium text-kle-muted">
                              Date and time
                            </dt>
                            <dd className="tabular-nums">
                              {formatDateTimeRange(event.startAt, event.endAt)}
                            </dd>
                          </div>
                        </div>

                        <div className="flex items-start gap-2.5">
                          <Users
                            className="mt-0.5 h-4 w-4 shrink-0 text-kle-navy"
                            aria-hidden="true"
                          />
                          <div>
                            <dt className="text-[11px] font-medium text-kle-muted">
                              Eligibility / participation scope
                            </dt>
                            <dd>{event.eligibilityText || 'Not supplied yet'}</dd>
                          </div>
                        </div>

                        {!event.posterUrl && (
                          <p className="mt-auto pt-1 text-[11px] text-kle-muted">
                            Poster not yet supplied · {event.eventType}
                          </p>
                        )}
                      </dl>
                    </div>
                  </RevealOnScroll>
                ))}
              </div>

              <div className="sr-only">
                <span>View Details</span>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
