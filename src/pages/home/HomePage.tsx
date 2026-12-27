import {
  ArrowRight,
  Bell,
  Bot,
  Briefcase,
  CalendarDays,
  ClipboardCheck,
  LayoutDashboard,
  Shield,
  UserPlus,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from '../../app/RouterContext.tsx';
import { AiAnnouncementTicker } from '../../components/announcements/AiAnnouncementTicker.tsx';
import {
  CinematicHero,
  KLE_DEFAULT_SLIDES,
  type CinematicSlide,
} from '../../components/cinematic/CinematicHero.tsx';
import { EventSearchBar } from '../../components/cinematic/EventSearchBar.tsx';
import { FeaturedEventCard } from '../../components/cinematic/FeaturedEventCard.tsx';
import { PlacementOpportunityCard } from '../../components/cinematic/PlacementOpportunityCard.tsx';
import { RevealOnScroll } from '../../components/cinematic/RevealOnScroll.tsx';
import { navigateWithViewTransition } from '../../components/cinematic/viewTransition.ts';
import {
  buildDynamicAnnouncementFeed,
  SAMPLE_APPROVED_EVENT_RESULTS,
} from '../../modules/announcements/feed.ts';
import {
  fetchEventsApi,
  type EventFilterCategory,
  type EventSummary,
} from '../../modules/events/api.ts';
import { useAuth } from '../../modules/identity/AuthContext.tsx';
import {
  fetchPlacementsApi,
  type PlacementDriveDto,
} from '../../modules/placements/api.ts';
import { Button, EmptyState, LoadingState } from '../../shared/ui/index.ts';

function matchesEventDate(event: EventSummary, selectedDate: string): boolean {
  if (!selectedDate.trim()) {
    return true;
  }
  const target = new Date(`${selectedDate}T00:00:00`);
  if (Number.isNaN(target.getTime())) {
    return true;
  }
  const targetDayStart = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  const targetDayEnd = targetDayStart + 86_400_000 - 1;
  const startMs = new Date(event.startAt).getTime();
  const endMs = event.endAt ? new Date(event.endAt).getTime() : startMs;
  if (Number.isNaN(startMs)) {
    return false;
  }
  return startMs <= targetDayEnd && endMs >= targetDayStart;
}

const STUDENT_HUB_LINKS = [
  {
    title: 'Student Dashboard',
    description: 'View upcoming events, quick access, and student portal links.',
    to: '/dashboard/student',
    icon: LayoutDashboard,
  },
  {
    title: 'Campus Events',
    description: 'Browse all approved hackathons, technical, and cultural events.',
    to: '/events',
    icon: CalendarDays,
  },
  {
    title: 'Common Event Calendar',
    description: 'Track approved technical and cultural events chronologically.',
    to: '/calendar',
    icon: CalendarDays,
  },
  {
    title: 'Placement Opportunities',
    description: 'Explore published drives, eligibility details, and privacy-safe updates.',
    to: '/placements',
    icon: Briefcase,
  },
  {
    title: 'AI Announcement',
    description: 'Dynamic LED ticker for upcoming events, updates, and approved winners.',
    to: '/announcements',
    icon: Bell,
  },
  {
    title: 'AI Event & Placement Assistance',
    description: 'Use grounded event guidance and structured placement preparation help.',
    to: '/assistants',
    icon: Bot,
  },
  {
    title: 'My Registrations',
    description: 'Sign up or sign in to submit and track individual or team registrations.',
    to: '/my-registrations',
    icon: ClipboardCheck,
  },
];

export function HomePage() {
  const { navigate } = useRouter();
  const { isAuthenticated, user } = useAuth();

  const [events, setEvents] = useState<EventSummary[]>([]);
  const [drives, setDrives] = useState<PlacementDriveDto[]>([]);
  const [loading, setLoading] = useState(true);

  // Single-college search state (no branch/college selector)
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<EventFilterCategory>('ALL');
  const [date, setDate] = useState('');

  // Public read-only fetch: everyone can browse approved events & placements; registration requires sign-up/sign-in.
  const loadPortalData = useCallback(async () => {
    setLoading(true);
    try {
      const [eventsRes, placementsRes] = await Promise.allSettled([
        fetchEventsApi({ category: 'ALL', collegeId: 'ALL' }),
        fetchPlacementsApi({ search: '', collegeId: 'ALL' }),
      ]);
      if (eventsRes.status === 'fulfilled') {
        setEvents(eventsRes.value.events);
      }
      if (placementsRes.status === 'fulfilled') {
        setDrives(placementsRes.value.drives);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPortalData();
  }, [loadPortalData]);

  // Keep generated campus photos for cinematic hero; prefer approved poster thumbnails when present
  const heroSlides = useMemo<readonly CinematicSlide[]>(() => {
    const posterPool = events.map((e) => e.posterUrl).filter((url): url is string => Boolean(url));
    return KLE_DEFAULT_SLIDES.map((slide, idx) => ({
      ...slide,
      thumbnailImageUrl: posterPool[idx] ?? slide.backdropImageUrl ?? null,
    }));
  }, [events]);

  const tickerItems = useMemo(
    () =>
      buildDynamicAnnouncementFeed({
        events,
        drives,
        results: SAMPLE_APPROVED_EVENT_RESULTS,
      }),
    [events, drives],
  );

  const filteredEvents = useMemo(() => {
    const query = search.trim().toLowerCase();
    return events.filter((event) => {
      if (category !== 'ALL' && event.displayCategory !== category) {
        return false;
      }
      if (!matchesEventDate(event, date)) {
        return false;
      }
      if (query) {
        const haystack = [
          event.title,
          event.eventType,
          event.displayCategoryLabel,
          event.venue ?? '',
          event.eligibilityText,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) {
          return false;
        }
      }
      return true;
    });
  }, [events, search, category, date]);

  const openEventDetails = (eventId: string) => {
    navigateWithViewTransition(() => navigate(`/events/${encodeURIComponent(eventId)}`));
  };

  const resetSearch = () => {
    setSearch('');
    setCategory('ALL');
    setDate('');
  };

  const scrollToFeatured = () => {
    const el = document.getElementById('featured-events-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const hasFilters = search.trim() !== '' || category !== 'ALL' || date.trim() !== '';

  return (
    <div className="bg-[linear-gradient(180deg,#F1F5F9_0%,#EFF6FF_55%,#F8FAFC_100%)] pb-16">
      {/* Full-bleed edge-to-edge Student Home hero */}
      <CinematicHero
        slides={heroSlides}
        fullBleed
        bottomOverlapPadding
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="accent"
              size="lg"
              className="rounded-full px-7 font-bold shadow-[0_14px_30px_-10px_rgba(249,115,22,0.72)]"
              onClick={() => navigate('/events')}
            >
              Explore Events
            </Button>
            <Button
              variant="outline"
              size="lg"
              className="rounded-full border-white/40 bg-white/10 px-7 font-semibold text-kle-white backdrop-blur-sm hover:border-white hover:bg-white/20"
              onClick={() => navigate('/placements')}
            >
              View Placements
            </Button>
          </div>
        }
      />

      {/* Overlapping frosted discovery bar — available to everyone */}
      <div className="relative z-20 mx-auto -mt-[8vh] max-w-6xl px-4 sm:-mt-[11vh] sm:px-6 lg:px-8">
        <EventSearchBar
          search={search}
          category={category}
          date={date}
          onSearchChange={setSearch}
          onCategoryChange={setCategory}
          onDateChange={setDate}
          onReset={resetSearch}
          onSubmit={scrollToFeatured}
          submitLabel="Find events"
          elevated
        />
      </div>

      {/* Centered editorial Student sections */}
      <div className="mx-auto mt-12 max-w-7xl space-y-16 px-4 sm:mt-16 sm:space-y-20 sm:px-6 lg:px-10">
        {/* Public access & registration note + Roles preview selector */}
        <div className="flex flex-col gap-4 rounded-2xl border border-kle-border-subtle bg-white/90 p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            {user ? (
              <p className="text-sm text-kle-slate">
                Signed in as <span className="font-bold text-kle-navy">{user.displayName}</span>
                {' · KLE College Student Portal'}
              </p>
            ) : (
              <>
                <p className="text-sm font-bold text-kle-navy">
                  Viewing Student Home (Public Access)
                </p>
                <p className="text-xs leading-relaxed text-kle-muted">
                  Anyone can browse demonstration events, placements, calendar, announcements, and
                  AI guidance. Create a student account when you are ready to try registration —
                  please do not enter real personal information while mock storage is active.
                </p>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!isAuthenticated ? (
              <>
                <Button
                  variant="accent"
                  size="sm"
                  className="rounded-full px-5 font-bold"
                  leftIcon={<UserPlus className="h-4 w-4" />}
                  onClick={() => navigate('/signup/student')}
                >
                  Student Sign Up
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-full px-5 font-semibold"
                  onClick={() => navigate('/login/student')}
                >
                  Student Sign In
                </Button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/dashboard/student')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-kle-navy transition-colors hover:text-kle-orange-text"
              >
                <span>Open Dashboard</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* v4.0 AI Announcement Written LED Ticker */}
        <AiAnnouncementTicker items={tickerItems} />

        {/* Featured Events Showcase — visible to all visitors */}
        <section
          id="featured-events-section"
          aria-labelledby="featured-events-heading"
          className="scroll-mt-24 space-y-8"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-xs font-bold tracking-[0.14em] uppercase text-kle-orange-text">
                Student Section · Featured Events
              </p>
              <h2
                id="featured-events-heading"
                className="font-display text-3xl leading-tight font-normal text-kle-navy sm:text-[2.5rem]"
              >
                Approved campus events
              </h2>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="rounded-full px-5 font-semibold"
              rightIcon={<ArrowRight className="h-4 w-4" />}
              onClick={() => navigate('/events')}
            >
              Browse all events
            </Button>
          </div>

          {loading ? (
            <LoadingState label="Loading approved events..." />
          ) : filteredEvents.length === 0 ? (
            <EmptyState
              title={hasFilters ? 'No matching events found' : 'No approved events published yet'}
              description={
                hasFilters
                  ? 'Try clearing your search keyword, category, or date filter.'
                  : 'Approved campus events hosted at KLE College will appear here once published.'
              }
              action={
                hasFilters ? (
                  <Button variant="secondary" size="sm" onClick={resetSearch}>
                    Reset filters
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredEvents.slice(0, 8).map((event, idx) => (
                <RevealOnScroll key={event.eventId} delayMs={idx * 90}>
                  <FeaturedEventCard
                    event={event}
                    onOpen={openEventDetails}
                    aspect="portrait"
                  />
                </RevealOnScroll>
              ))}
            </div>
          )}
        </section>

        {/* Placements Showcase — visible to all visitors */}
        <section aria-labelledby="home-placements-heading" className="space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-xs font-bold tracking-[0.14em] uppercase text-kle-orange-text">
                Student Section · Placements
              </p>
              <h2
                id="home-placements-heading"
                className="font-display text-3xl leading-tight font-normal text-kle-navy sm:text-[2.5rem]"
              >
                Placement opportunities
              </h2>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="rounded-full px-5 font-semibold"
              rightIcon={<ArrowRight className="h-4 w-4" />}
              onClick={() => navigate('/placements')}
            >
              View all placements
            </Button>
          </div>

          {loading ? (
            <LoadingState label="Loading placement drives..." />
          ) : drives.length === 0 ? (
            <EmptyState
              title="No published placement drives"
              description="Authorised company drives will appear here separately from campus events."
            />
          ) : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {drives.slice(0, 3).map((drive, idx) => (
                <RevealOnScroll key={drive.driveId} delayMs={idx * 90}>
                  <PlacementOpportunityCard
                    drive={drive}
                    onOpen={(driveId) => navigate(`/placements/${encodeURIComponent(driveId)}`)}
                  />
                </RevealOnScroll>
              ))}
            </div>
          )}
        </section>

        {/* Student-Permitted Pages Hub */}
        <section aria-labelledby="campus-hub-heading" className="space-y-8">
          <div className="space-y-1.5">
            <p className="text-xs font-bold tracking-[0.14em] uppercase text-kle-orange-text">
              Student Sections &amp; Quick Access
            </p>
            <h2
              id="campus-hub-heading"
              className="font-display text-3xl leading-tight font-normal text-kle-navy sm:text-[2.5rem]"
            >
              Everything available to students
            </h2>
          </div>

          <div className="grid grid-cols-1 divide-y divide-kle-border-subtle border-y border-kle-border-subtle sm:grid-cols-2 sm:gap-x-10 sm:divide-y-0 lg:grid-cols-3">
            {STUDENT_HUB_LINKS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.to}
                  type="button"
                  onClick={() => navigate(item.to)}
                  className="group flex items-start gap-4 border-b border-kle-border-subtle py-6 text-left transition-colors hover:bg-white/60 sm:px-3"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-kle-light-blue text-kle-navy transition-colors duration-200 group-hover:bg-kle-navy group-hover:text-kle-white">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2 text-[0.95rem] font-bold text-kle-navy">
                      <span>{item.title}</span>
                      <ArrowRight
                        className="h-4 w-4 shrink-0 text-kle-muted transition-transform duration-200 group-hover:translate-x-1 group-hover:text-kle-navy"
                        aria-hidden="true"
                      />
                    </span>
                    <span className="mt-1 block text-xs leading-relaxed text-kle-muted">
                      {item.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-kle-muted">
            <span className="inline-flex items-center gap-2">
              <Briefcase className="h-3.5 w-3.5 text-kle-navy" aria-hidden="true" />
              Placements and events stay strictly separated.
            </span>
            <span className="inline-flex items-center gap-2">
              <Shield className="h-3.5 w-3.5 text-kle-navy" aria-hidden="true" />
              Student sign up is required for event registration and personal tracking.
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}
