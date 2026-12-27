import { Pause, Play } from 'lucide-react';
import { useState } from 'react';
import { useRouter } from '../../app/RouterContext.tsx';
import type { DynamicAnnouncementItem } from '../../modules/announcements/feed.ts';

/**
 * v4.0 AI Announcement Written LED Ticker.
 * Exact required visual tokens: bezel #120606, screen #2a0303, text #ff2a1f, monospace font,
 * radial dot-matrix background, stationary white headings (TYPE | EVENT / UPDATE | DATE / TIME | STATUS),
 * continuous right-to-left loop, pause on hover + accessible toggle, responsive, NO audio.
 */
export function AiAnnouncementTicker({
  items,
  compact = false,
}: {
  items: readonly DynamicAnnouncementItem[];
  compact?: boolean;
}) {
  const { navigate } = useRouter();
  const [paused, setPaused] = useState(false);

  if (items.length === 0) {
    return null;
  }

  const doubled = [...items, ...items];

  return (
    <section
      aria-label="AI Announcement ticker"
      className="kle-led-bezel overflow-hidden rounded-xl p-2 sm:p-2.5"
    >
      <div className="kle-led-screen overflow-hidden rounded-lg border border-[#4a0b0b]">
        {/* Stationary column headings */}
        <div className="flex items-center justify-between gap-3 border-b border-[#5b1111] bg-[#1b0404]/95 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-white sm:text-[11px]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="whitespace-nowrap">TYPE</span>
            <span aria-hidden="true" className="text-[#ff2a1f]/60">|</span>
            <span className="whitespace-nowrap">EVENT / UPDATE</span>
            <span aria-hidden="true" className="hidden text-[#ff2a1f]/60 sm:inline">|</span>
            <span className="hidden whitespace-nowrap sm:inline">DATE / TIME</span>
            <span aria-hidden="true" className="hidden text-[#ff2a1f]/60 md:inline">|</span>
            <span className="hidden whitespace-nowrap md:inline">STATUS</span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden text-[10px] font-medium tracking-normal text-orange-200 sm:inline">
              AI Announcement · Sample Data
            </span>
            <button
              type="button"
              onClick={() => setPaused((prev) => !prev)}
              aria-pressed={paused}
              aria-label={paused ? 'Resume announcement ticker' : 'Pause announcement ticker'}
              className="inline-flex min-h-[26px] items-center gap-1 rounded border border-white/25 bg-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white transition-colors hover:bg-white/20"
            >
              {paused ? (
                <Play className="h-3 w-3" aria-hidden="true" />
              ) : (
                <Pause className="h-3 w-3" aria-hidden="true" />
              )}
              <span>{paused ? 'Play' : 'Pause'}</span>
            </button>
          </div>
        </div>

        {/* Continuous right-to-left scrolling marquee */}
        <div className={`kle-led-viewport overflow-hidden ${compact ? 'py-2' : 'py-2.5 sm:py-3'}`}>
          <div
            className="kle-led-track items-center gap-8"
            data-paused={paused ? 'true' : 'false'}
          >
            {doubled.map((item, idx) => (
              <button
                key={`${item.id}-${idx}`}
                type="button"
                tabIndex={idx >= items.length ? -1 : 0}
                aria-hidden={idx >= items.length ? true : undefined}
                onClick={() => navigate(item.targetHref)}
                className="kle-led-text inline-flex shrink-0 items-center gap-3 whitespace-nowrap text-xs font-semibold tracking-wide transition-opacity hover:opacity-80 sm:text-sm"
              >
                <span className="border border-[#ff2a1f]/45 bg-[#3e0606] px-1.5 py-0.5 text-[10px] uppercase tracking-wider">
                  {item.category}
                </span>
                <span>{item.title}</span>
                <span className="text-[#ff8a80] text-[11px] tabular-nums">
                  {item.dateTimeLabel}
                </span>
                <span className="text-[#ffb3ad] text-[11px] uppercase">
                  [{item.statusLabel}]
                </span>
                <span aria-hidden="true" className="pl-2 text-[#ff2a1f]/55">
                  ◆◆
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
