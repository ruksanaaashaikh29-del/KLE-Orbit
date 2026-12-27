import { ArrowRight, Megaphone, Trophy } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from '../../app/RouterContext.tsx';
import { AiAnnouncementTicker } from '../../components/announcements/AiAnnouncementTicker.tsx';
import {
  buildDynamicAnnouncementFeed,
  SAMPLE_APPROVED_EVENT_RESULTS,
  type AnnouncementCategory,
} from '../../modules/announcements/feed.ts';
import { fetchEventsApi, type EventSummary } from '../../modules/events/api.ts';
import { fetchPlacementsApi, type PlacementDriveDto } from '../../modules/placements/api.ts';
import {
  AlertBanner,
  Button,
  Card,
  PageHeader,
  SectionHeader,
} from '../../shared/ui/index.ts';

const CATEGORIES: readonly AnnouncementCategory[] = [
  'Upcoming Events',
  'Important Updates',
  'Winners and Achievements',
];

export function AnnouncementsPage() {
  const { navigate } = useRouter();
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [drives, setDrives] = useState<PlacementDriveDto[]>([]);

  const loadSources = useCallback(async () => {
    const [evtRes, plcRes] = await Promise.allSettled([
      fetchEventsApi({ category: 'ALL', collegeId: 'ALL' }),
      fetchPlacementsApi({ search: '', collegeId: 'ALL' }),
    ]);
    if (evtRes.status === 'fulfilled') setEvents(evtRes.value.events);
    if (plcRes.status === 'fulfilled') setDrives(plcRes.value.drives);
  }, []);

  useEffect(() => {
    void loadSources();
  }, [loadSources]);

  const feed = useMemo(
    () =>
      buildDynamicAnnouncementFeed({
        events,
        drives,
        results: SAMPLE_APPROVED_EVENT_RESULTS,
      }),
    [events, drives],
  );

  return (
    <div className="space-y-8">
      <PageHeader
        title="AI Announcement"
        description="Dynamic written announcement ticker populated from approved event, placement, and separate event-result records across three fixed categories."
        actions={
          <Button variant="outline" size="sm" onClick={() => navigate('/assistants')}>
            Open AI Assistants
          </Button>
        }
      />

      <AlertBanner
        tone="info"
        title="Sample data prototype · No audio"
        description="Ticker rows below are generated dynamically from approved source records, deduplicated, and filtered so expired events are never shown as upcoming. Winner positions come strictly from separate approved event-result records. Announcement add/edit/remove governance remains an open decision."
      />

      <AiAnnouncementTicker items={feed} />

      <div className="space-y-6">
        {CATEGORIES.map((category) => {
          const rows = feed.filter((item) => item.category === category);
          return (
            <section key={category} className="space-y-3">
              <SectionHeader
                title={category}
                description={
                  category === 'Winners and Achievements'
                    ? 'Retrieved strictly from separate approved event-result records (never inferred from registrations).'
                    : `${rows.length} active announcement(s).`
                }
              />
              <Card padding="none" className="overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left text-sm">
                    <thead className="bg-kle-soft-grey text-xs font-semibold uppercase tracking-wide text-kle-navy">
                      <tr>
                        <th className="px-4 py-3">Type</th>
                        <th className="px-4 py-3">Event / Update</th>
                        <th className="px-4 py-3">Date / Time</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Link</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-kle-border-subtle bg-kle-white">
                      {rows.map((row) => (
                        <tr key={row.id}>
                          <td className="px-4 py-3 text-xs font-semibold text-kle-navy">
                            <span className="inline-flex items-center gap-1.5">
                              {category === 'Winners and Achievements' ? (
                                <Trophy className="h-3.5 w-3.5 text-kle-orange" aria-hidden="true" />
                              ) : (
                                <Megaphone className="h-3.5 w-3.5 text-kle-navy" aria-hidden="true" />
                              )}
                              {row.category}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-medium text-kle-slate">{row.title}</td>
                          <td className="px-4 py-3 text-xs text-kle-muted tabular-nums">
                            {row.dateTimeLabel}
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold text-kle-navy">
                            {row.statusLabel}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => navigate(row.targetHref)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-kle-navy hover:text-kle-orange-text"
                            >
                              <span>Open</span>
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </section>
          );
        })}
      </div>
    </div>
  );
}
