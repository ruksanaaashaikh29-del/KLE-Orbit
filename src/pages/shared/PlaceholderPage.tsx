import { EmptyState, PageHeader } from '../../shared/ui/index.ts';

interface PlaceholderPageProps {
  title: string;
  subtitle: string;
  boundaryNote: string;
}

export function PlaceholderPage({ title, subtitle, boundaryNote }: PlaceholderPageProps) {
  return (
    <div className="space-y-6">
      <PageHeader title={title} description={subtitle} />
      <EmptyState title="Scheduled for a later stage" description={boundaryNote} />
    </div>
  );
}
