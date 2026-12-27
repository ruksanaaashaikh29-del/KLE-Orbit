import { ArrowRight, CalendarClock, ImageOff, MapPin } from 'lucide-react';
import { useState } from 'react';
import type { EventSummary } from '../../modules/events/api.ts';
import { eventPosterTransitionStyle } from './viewTransition.ts';

function formatCardDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return 'Date TBD';
  }
  return date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function getFallbackGradient(category: EventSummary['displayCategory']): string {
  if (category === 'CULTURAL') {
    return 'bg-[radial-gradient(ellipse_at_75%_22%,rgba(249,115,22,0.52),transparent_52%),linear-gradient(155deg,#102A56_0%,#1E3A6E_55%,#7C2D12_100%)]';
  }
  if (category === 'HACKATHON') {
    return 'bg-[radial-gradient(ellipse_at_25%_20%,rgba(56,189,248,0.38),transparent_50%),radial-gradient(ellipse_at_80%_75%,rgba(249,115,22,0.42),transparent_52%),linear-gradient(150deg,#091933_0%,#102A56_62%,#1D4ED8_100%)]';
  }
  return 'bg-[radial-gradient(ellipse_at_70%_25%,rgba(251,146,60,0.42),transparent_50%),linear-gradient(155deg,#0B1E3E_0%,#102A56_60%,#1E40AF_100%)]';
}

/**
 * Editorial tall-portrait event card with full-bleed poster framing, smooth 1.07x hover zoom,
 * dark measured bottom scrim, unboxed quiet metadata, and shared-element poster transition name.
 */
export function FeaturedEventCard({
  event,
  onOpen,
  aspect = 'portrait',
}: {
  event: EventSummary;
  onOpen: (eventId: string) => void;
  aspect?: 'portrait' | 'landscape';
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(event.posterUrl) && !imgFailed;

  return (
    <article
      onClick={() => onOpen(event.eventId)}
      className="group relative flex cursor-pointer flex-col overflow-hidden rounded-[22px] bg-[#0B1E3E] shadow-[0_14px_34px_-18px_rgba(16,42,86,0.4)] transition-all duration-300 ease-out hover:-translate-y-1.5 hover:shadow-[0_24px_48px_-20px_rgba(16,42,86,0.52)]"
    >
      <div
        style={eventPosterTransitionStyle(event.eventId)}
        className={[
          'relative w-full overflow-hidden',
          aspect === 'portrait' ? 'aspect-[203/268]' : 'aspect-[16/10]',
        ].join(' ')}
      >
        {showImage ? (
          <img
            src={event.posterUrl!}
            alt={`Poster for ${event.title}`}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.07]"
          />
        ) : (
          <div
            className={[
              'flex h-full w-full flex-col items-center justify-center p-6 text-center text-white/85 transition-transform duration-500 ease-out group-hover:scale-[1.07]',
              getFallbackGradient(event.displayCategory),
            ].join(' ')}
          >
            <ImageOff className="h-7 w-7 opacity-80" aria-hidden="true" />
            <span className="mt-2 text-xs font-medium text-white/85">Poster not yet supplied</span>
          </div>
        )}

        {/* Measured contrast scrim ensuring >= 4.5:1 legibility for bottom white copy */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(8,21,44,0.44)_0%,rgba(8,21,44,0.08)_38%,rgba(6,17,36,0.72)_70%,rgba(6,17,36,0.95)_100%)]"
        />

        {/* Subtle top-left frosted category anchor */}
        <div className="pointer-events-none absolute inset-x-4 top-4 flex items-center justify-between gap-2">
          <span className="rounded-lg bg-[#08152C]/55 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-white backdrop-blur-md">
            {event.displayCategoryLabel}
          </span>
          {event.isSyntheticSample && (
            <span className="text-[11px] font-semibold text-orange-200 drop-shadow-sm">
              Sample record
            </span>
          )}
        </div>

        {/* Bottom-aligned editorial details */}
        <div className="absolute inset-x-0 bottom-0 flex flex-col gap-2.5 p-5">
          <h3 className="font-display line-clamp-2 text-[1.45rem] leading-[1.15] font-normal text-kle-white">
            {event.title}
          </h3>

          <div className="space-y-1 text-xs font-medium text-slate-100/90">
            <p className="flex items-center gap-1.5 tabular-nums">
              <CalendarClock className="h-3.5 w-3.5 shrink-0 text-orange-300" aria-hidden="true" />
              <span>{formatCardDate(event.startAt)}</span>
            </p>
            {event.venue && (
              <p className="flex items-center gap-1.5 truncate">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-orange-300" aria-hidden="true" />
                <span className="truncate">{event.venue}</span>
              </p>
            )}
          </div>

          <div className="pt-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpen(event.eventId);
              }}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-white/95 px-4 py-2 text-xs font-bold text-kle-navy transition-all duration-200 group-hover:bg-kle-orange group-hover:text-[#08152C]"
            >
              <span>View Details</span>
              <ArrowRight
                className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
