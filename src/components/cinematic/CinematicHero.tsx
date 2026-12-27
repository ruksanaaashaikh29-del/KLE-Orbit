import {
  Briefcase,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Music2,
  ShieldCheck,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import heroCulturalImg from '../../assets/images/hero_cultural_festival_1798367767821.jpg';
import heroPlacementImg from '../../assets/images/hero_placement_seminar_1798367767492.jpg';
import heroTechImg from '../../assets/images/hero_tech_symposium_1798367766925.jpg';

export interface CinematicSlide {
  id: string;
  kicker: string;
  headline: string;
  caption: string;
  thumbnailLabel: string;
  thumbnailImageUrl?: string | null;
  backdropImageUrl?: string | null;
  backdropVariant: 'events' | 'activities' | 'placements';
}

const DEFAULT_SLIDE_IMAGES: Record<CinematicSlide['backdropVariant'], string> = {
  events: heroTechImg,
  activities: heroCulturalImg,
  placements: heroPlacementImg,
};

const DEFAULT_BACKDROPS: Record<CinematicSlide['backdropVariant'], string> = {
  events:
    'bg-[radial-gradient(ellipse_at_78%_28%,rgba(249,115,22,0.42),transparent_48%),radial-gradient(ellipse_at_20%_72%,rgba(37,99,235,0.45),transparent_52%),linear-gradient(135deg,#0B1E3E_0%,#102A56_48%,#1E3A6E_78%,#7C2D12_100%)]',
  activities:
    'bg-[radial-gradient(ellipse_at_24%_26%,rgba(249,115,22,0.38),transparent_46%),radial-gradient(ellipse_at_82%_70%,rgba(59,130,246,0.44),transparent_52%),linear-gradient(125deg,#091933_0%,#102A56_45%,#1D4ED8_82%,#9A3412_100%)]',
  placements:
    'bg-[radial-gradient(ellipse_at_68%_22%,rgba(251,146,60,0.36),transparent_45%),radial-gradient(ellipse_at_18%_75%,rgba(14,165,233,0.30),transparent_52%),linear-gradient(140deg,#0A1C3A_0%,#102A56_52%,#1E293B_82%,#9A3412_100%)]',
};

function SlideGlyph({ variant }: { variant: CinematicSlide['backdropVariant'] }) {
  if (variant === 'activities') {
    return (
      <span className="inline-flex items-center gap-1">
        <Cpu className="h-4 w-4" aria-hidden="true" />
        <Music2 className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
    );
  }
  if (variant === 'placements') {
    return <Briefcase className="h-4 w-4" aria-hidden="true" />;
  }
  return <CalendarDays className="h-4 w-4" aria-hidden="true" />;
}

export const KLE_DEFAULT_SLIDES: readonly CinematicSlide[] = [
  {
    id: 'discover-events',
    kicker: 'KLE Connect · Campus portal',
    headline: 'Discover Campus Events',
    caption:
      'Browse approved hackathons, technical symposiums, and cultural programmes hosted at KLE College in one unified space.',
    thumbnailLabel: 'Campus Events',
    backdropImageUrl: heroTechImg,
    backdropVariant: 'events',
  },
  {
    id: 'explore-activities',
    kicker: 'Technical & Cultural · Verified listings',
    headline: 'Explore Technical and Cultural Activities',
    caption:
      'Compare schedules, venues, eligibility, and registration deadlines at a glance — published through formal faculty review.',
    thumbnailLabel: 'Tech & Cultural',
    backdropImageUrl: heroCulturalImg,
    backdropVariant: 'activities',
  },
  {
    id: 'discover-placements',
    kicker: 'Placements · Dedicated & privacy-safe',
    headline: 'Discover Placement Opportunities',
    caption:
      'Explore concise company drives, required skills, eligibility criteria, and verified hiring updates kept separate from campus events.',
    thumbnailLabel: 'Placements',
    backdropImageUrl: heroPlacementImg,
    backdropVariant: 'placements',
  },
];

export interface CinematicHeroProps {
  slides?: readonly CinematicSlide[];
  actions?: ReactNode;
  topBrandSlot?: ReactNode;
  bottomOverlapPadding?: boolean;
  autoAdvanceMs?: number;
  fullBleed?: boolean;
}

const WIPE_DURATION_MS = 1250;

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function CinematicHero({
  slides = KLE_DEFAULT_SLIDES,
  actions,
  topBrandSlot,
  bottomOverlapPadding = false,
  autoAdvanceMs = 7200,
  fullBleed = true,
}: CinematicHeroProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [incomingIndex, setIncomingIndex] = useState<number | null>(null);
  const [wipeProgress, setWipeProgress] = useState(1);
  const [paused, setPaused] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [parallax, setParallax] = useState({ x: 0, y: 0 });

  const rafRef = useRef<number | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const count = slides.length;
  const displayedSlide = slides[incomingIndex ?? activeIndex] ?? slides[0];

  const triggerSlideChange = useCallback(
    (targetIdx: number) => {
      if (targetIdx === activeIndex || incomingIndex !== null || count <= 1) {
        return;
      }

      const prefersReduced =
        typeof window !== 'undefined' &&
        (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);

      if (prefersReduced) {
        setActiveIndex(targetIdx);
        return;
      }

      setIncomingIndex(targetIdx);
      setWipeProgress(0);
      const startTime = performance.now();

      const step = (now: number) => {
        const elapsed = now - startTime;
        const linear = Math.min(1, elapsed / WIPE_DURATION_MS);
        const eased = easeInOutCubic(linear);
        setWipeProgress(eased);

        if (linear < 1) {
          rafRef.current = window.requestAnimationFrame(step);
        } else {
          rafRef.current = null;
          setActiveIndex(targetIdx);
          setIncomingIndex(null);
          setWipeProgress(1);
        }
      };

      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      rafRef.current = window.requestAnimationFrame(step);
    },
    [activeIndex, incomingIndex, count],
  );

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (count <= 1 || paused || incomingIndex !== null) {
      return;
    }
    const prefersReduced =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
    if (prefersReduced) {
      return;
    }

    const timer = window.setInterval(() => {
      triggerSlideChange((activeIndex + 1) % count);
    }, autoAdvanceMs);

    return () => window.clearInterval(timer);
  }, [count, paused, incomingIndex, activeIndex, autoAdvanceMs, triggerSlideChange]);

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse' || !sectionRef.current) {
      return;
    }
    const prefersReduced =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
    if (prefersReduced) {
      return;
    }
    const rect = sectionRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setParallax({ x: nx * -16, y: ny * -10 });
  };

  const handlePointerLeave = () => {
    setPaused(false);
    setParallax({ x: 0, y: 0 });
  };

  const goPrev = () => triggerSlideChange((activeIndex - 1 + count) % count);
  const goNext = () => triggerSlideChange((activeIndex + 1) % count);

  // Soft right-to-left wipe edge coordinate (115% -> -18%)
  const edgePct = 115 - wipeProgress * 133;
  const incomingMask =
    incomingIndex !== null
      ? `linear-gradient(to left, #000 0%, #000 ${Math.max(0, 100 - edgePct - 14)}%, transparent ${Math.min(100, Math.max(0, 100 - edgePct + 14))}%)`
      : undefined;

  const renderSlideBackdrop = (slide: CinematicSlide, scaleStyle: string, isTopWipe = false) => {
    const imgUrl = slide.backdropImageUrl ?? DEFAULT_SLIDE_IMAGES[slide.backdropVariant];
    const showPhoto = Boolean(imgUrl) && !failedImages[slide.id];

    return (
      <div
        className={[
          'pointer-events-none absolute inset-0 overflow-hidden',
          DEFAULT_BACKDROPS[slide.backdropVariant],
        ].join(' ')}
        style={
          isTopWipe
            ? {
                WebkitMaskImage: incomingMask,
                maskImage: incomingMask,
              }
            : undefined
        }
      >
        <div
          className="absolute -inset-6 transition-transform duration-700 ease-out"
          style={{
            transform: `translate3d(${parallax.x}px, ${parallax.y}px, 0) ${scaleStyle}`,
          }}
        >
          {showPhoto && (
            <img
              src={imgUrl!}
              alt=""
              referrerPolicy="no-referrer"
              onError={() =>
                setFailedImages((prev) => ({
                  ...prev,
                  [slide.id]: true,
                }))
              }
              className={[
                'h-full w-full object-cover object-center',
                !isTopWipe ? 'kle-hero-bg-active' : '',
              ].join(' ')}
            />
          )}
        </div>

        {/* Measured navy atmospheric veil ensuring crisp contrast for white display text */}
        <div className="absolute inset-0 bg-[linear-gradient(96deg,rgba(8,21,44,0.88)_0%,rgba(16,42,86,0.58)_44%,rgba(16,42,86,0.22)_100%)]" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(8,21,44,0.48)_0%,rgba(8,21,44,0.08)_38%,rgba(8,21,44,0.34)_72%,#F1F5F9_100%)]" />
      </div>
    );
  };

  const baseSlide = slides[activeIndex] ?? slides[0];
  const wipingSlide = incomingIndex !== null ? slides[incomingIndex] : null;

  return (
    <section
      ref={sectionRef}
      aria-label="KLE Connect highlights"
      aria-roledescription="carousel"
      onMouseEnter={() => setPaused(true)}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') {
          goPrev();
        } else if (e.key === 'ArrowRight') {
          goNext();
        }
      }}
      className={[
        'relative flex w-full flex-col justify-between overflow-hidden bg-[#08152C] text-kle-white',
        fullBleed
          ? 'min-h-[680px] lg:min-h-[min(100svh,900px)]'
          : 'min-h-[560px] rounded-[28px] shadow-lg',
        bottomOverlapPadding ? 'pb-28 sm:pb-36' : 'pb-14 sm:pb-20',
      ].join(' ')}
    >
      {/* Base active backdrop */}
      {renderSlideBackdrop(baseSlide, 'scale(1)')}

      {/* Masked right-to-left incoming backdrop wipe */}
      {wipingSlide &&
        renderSlideBackdrop(
          wipingSlide,
          `scale(${(1.06 - wipeProgress * 0.06).toFixed(4)})`,
          true,
        )}

      {/* Drifting screen-blended volumetric mist layers */}
      <div
        aria-hidden="true"
        className="kle-cloud-a pointer-events-none absolute -inset-x-1/4 top-[14%] h-[46%]"
      />
      <div
        aria-hidden="true"
        className="kle-cloud-b pointer-events-none absolute -inset-x-1/4 bottom-[18%] h-[42%]"
      />

      {/* Luminous misty leading-edge band during right-to-left wipe */}
      {wipingSlide && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 z-10 w-[26vw] min-w-[220px] -translate-x-1/2"
          style={{
            left: `${edgePct}%`,
            background:
              'radial-gradient(ellipse 50% 65% at 50% 50%, rgba(239,246,255,0.48) 0%, rgba(255,237,213,0.18) 38%, transparent 74%)',
            filter: 'blur(26px)',
            mixBlendMode: 'screen',
            opacity: Math.sin(wipeProgress * Math.PI),
          }}
        />
      )}

      {/* Seamless top brand bar slot when rendered on Welcome (/) without AppShell Header */}
      <div className="relative z-20 mx-auto w-full max-w-7xl px-5 pt-6 sm:px-8 lg:px-10">
        {topBrandSlot ? (
          <div className="flex items-center justify-between gap-4 border-b border-white/15 pb-5">
            {topBrandSlot}
          </div>
        ) : (
          <div className="h-[74px]" aria-hidden="true" />
        )}
      </div>

      {/* Main editorial focal anchor + concentric-ring circular thumbnail rail */}
      <div className="relative z-20 mx-auto my-auto grid w-full max-w-7xl gap-10 px-5 pt-8 sm:px-8 lg:grid-cols-12 lg:items-center lg:gap-8 lg:px-10 lg:pt-4">
        {/* Left: Giant Gilda Display frosted headline + wiping caption + actions */}
        <div
          key={displayedSlide.id}
          aria-live="polite"
          className="kle-mist-caption space-y-5 lg:col-span-8"
        >
          <p className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.12em] uppercase text-orange-200/95 sm:text-[0.8rem]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-kle-orange" aria-hidden="true" />
            <span>{displayedSlide.kicker}</span>
          </p>

          <h1 className="kle-hero-headline max-w-4xl text-[clamp(2.5rem,6vw,4.9rem)] leading-[1.03] font-normal tracking-[-0.02em]">
            {displayedSlide.headline}
          </h1>

          <div className="kle-caption-reveal flex max-w-2xl items-start gap-4">
            <span
              aria-hidden="true"
              className="mt-1.5 h-10 w-[3px] shrink-0 rounded-full bg-gradient-to-b from-kle-orange to-kle-orange/20"
            />
            <p className="text-[0.98rem] leading-[1.65] font-normal text-slate-100/92 sm:text-[1.08rem]">
              {displayedSlide.caption}
            </p>
          </div>

          {actions && <div className="flex flex-wrap items-center gap-3.5 pt-3">{actions}</div>}
        </div>

        {/* Right: Concentric-ring circular thumbnail column (desktop) / row (mobile) */}
        <div className="flex flex-col items-start gap-6 lg:col-span-4 lg:items-end">
          <div className="relative flex flex-row items-center gap-4 lg:flex-col lg:items-end lg:gap-5">
            {/* Subtle concentric rings anchored behind the thumbnail rail on desktop */}
            <div
              aria-hidden="true"
              className="pointer-events-none hidden lg:block"
            >
              <span className="kle-hero-ring absolute -right-10 top-1/2 h-[220px] w-[220px] -translate-y-1/2 rounded-full border border-white/15" />
              <span className="kle-hero-ring absolute -right-24 top-1/2 h-[330px] w-[330px] -translate-y-1/2 rounded-full border border-white/10 [animation-delay:1.8s]" />
              <span className="absolute right-8 top-8 bottom-8 w-px bg-gradient-to-b from-transparent via-white/25 to-transparent" />
            </div>

            <div
              className="relative z-10 flex flex-row items-center gap-3 sm:gap-4 lg:flex-col lg:items-end lg:gap-5"
              role="tablist"
              aria-label="Choose highlight slide"
            >
              {slides.map((slide, idx) => {
                const isActive = idx === (incomingIndex ?? activeIndex);
                const thumbUrl =
                  slide.thumbnailImageUrl ??
                  slide.backdropImageUrl ??
                  DEFAULT_SLIDE_IMAGES[slide.backdropVariant];

                return (
                  <button
                    key={slide.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={`Show slide ${idx + 1}: ${slide.headline}`}
                    onClick={() => triggerSlideChange(idx)}
                    className="group relative flex flex-col items-center gap-1.5 rounded-full lg:flex-row lg:gap-3.5 focus-visible:outline-kle-orange"
                  >
                    {/* Desktop label positioned left of active ring */}
                    <span
                      className={[
                        'hidden whitespace-nowrap text-right text-xs font-semibold tracking-wide transition-all duration-300 lg:block',
                        isActive
                          ? 'translate-x-0 text-white opacity-100'
                          : 'translate-x-2 text-slate-200/70 opacity-75 group-hover:translate-x-0 group-hover:text-white group-hover:opacity-100',
                      ].join(' ')}
                    >
                      {slide.thumbnailLabel}
                    </span>

                    <span
                      className={[
                        'relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 transition-all duration-300 sm:h-16 sm:w-16',
                        isActive
                          ? 'scale-110 border-kle-orange shadow-[0_0_0_5px_rgba(249,115,22,0.22),0_12px_28px_rgba(0,0,0,0.45)]'
                          : 'border-white/45 opacity-80 hover:scale-105 hover:border-white hover:opacity-100',
                        DEFAULT_BACKDROPS[slide.backdropVariant],
                      ].join(' ')}
                    >
                      {thumbUrl ? (
                        <img
                          src={thumbUrl}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="text-kle-white">
                          <SlideGlyph variant={slide.backdropVariant} />
                        </span>
                      )}
                    </span>

                    <span
                      className={[
                        'whitespace-nowrap text-[11px] font-semibold transition-colors lg:hidden',
                        isActive ? 'text-orange-200' : 'text-slate-200/80 group-hover:text-white',
                      ].join(' ')}
                    >
                      {slide.thumbnailLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Slide controls */}
          <div className="relative z-10 flex items-center gap-2.5 lg:pr-1">
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous slide"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/30 bg-white/10 text-kle-white backdrop-blur-sm transition-all duration-200 hover:scale-105 hover:border-white/75 hover:bg-white/20"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="min-w-[3.4rem] text-center text-xs font-semibold tracking-wider text-slate-100/90 tabular-nums">
              {String((incomingIndex ?? activeIndex) + 1).padStart(2, '0')} /{' '}
              {String(count).padStart(2, '0')}
            </span>
            <button
              type="button"
              onClick={goNext}
              aria-label="Next slide"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/30 bg-white/10 text-kle-white backdrop-blur-sm transition-all duration-200 hover:scale-105 hover:border-white/75 hover:bg-white/20"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom spacer for seamless fade */}
      <div className="h-2" aria-hidden="true" />
    </section>
  );
}
