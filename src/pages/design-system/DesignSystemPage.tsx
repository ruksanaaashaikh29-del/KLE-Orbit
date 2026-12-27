import { useState, type FormEvent } from 'react';
import {
  AlertBanner,
  BrandMark,
  Button,
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  CheckboxField,
  ConfirmDialog,
  Dialog,
  EmptyState,
  ErrorState,
  LoadingState,
  MetadataRow,
  PageHeader,
  ResponsiveGrid,
  SectionHeader,
  SelectField,
  SuccessState,
  TextArea,
  TextInput,
} from '../../shared/ui/index.ts';

const PALETTE_SWATCHES = [
  { name: 'Navy blue', hex: '#102A56', className: 'bg-kle-navy', textClass: 'text-white' },
  { name: 'Orange', hex: '#F97316', className: 'bg-kle-orange', textClass: 'text-kle-navy' },
  { name: 'Light blue', hex: '#EFF6FF', className: 'bg-kle-light-blue', textClass: 'text-kle-navy' },
  { name: 'White', hex: '#FFFFFF', className: 'bg-kle-white', textClass: 'text-kle-navy' },
  { name: 'Dark slate', hex: '#1E293B', className: 'bg-kle-slate', textClass: 'text-white' },
  { name: 'Soft grey', hex: '#F1F5F9', className: 'bg-kle-soft-grey', textClass: 'text-kle-navy' },
];

type PreviewState = 'loading' | 'empty' | 'success' | 'error';

export function DesignSystemPage() {
  const [sampleTitle, setSampleTitle] = useState('');
  const [sampleCategory, setSampleCategory] = useState('technical');
  const [sampleSummary, setSampleSummary] = useState('');
  const [sampleConfirm, setSampleConfirm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState(false);
  const [infoDialogOpen, setInfoDialogOpen] = useState(false);
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [confirmStatus, setConfirmStatus] = useState<string | null>(null);
  const [activeState, setActiveState] = useState<PreviewState>('loading');

  const handleSampleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setConfirmStatus(null);
    if (!sampleTitle.trim()) {
      setFormSuccess(false);
      setFormError('Please enter a sample title to validate the error state.');
      return;
    }
    setFormError(null);
    setFormSuccess(true);
  };

  return (
    <div className="space-y-10">
      <PageHeader
        title="Design System & Common Interface"
        description="Interactive Stage 2 library using sample data only. All future feature modules reuse these tokens, controls, layouts, and accessible states."
      />

      {/* 1. Approved palette & typography */}
      <section aria-labelledby="palette-heading" className="space-y-4">
        <SectionHeader
          title="Colour palette and typography"
          description="Poppins font family paired with the exact documented colour tokens."
        />
        <ResponsiveGrid columns={3}>
          {PALETTE_SWATCHES.map((swatch) => (
            <Card key={swatch.hex} padding="none" className="overflow-hidden">
              <div className={`flex h-20 items-end p-4 ${swatch.className} ${swatch.textClass}`}>
                <span className="font-mono text-sm font-semibold tabular-nums">{swatch.hex}</span>
              </div>
              <div className="border-t border-kle-border-subtle px-4 py-3 text-sm font-medium text-kle-navy">
                {swatch.name}
              </div>
            </Card>
          ))}
        </ResponsiveGrid>
        <Card surface="lightBlue" padding="md">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-kle-navy">Official logo slot</p>
              <p className="mt-0.5 text-xs text-kle-muted">
                No KLE logo image has been uploaded yet. The wordmark displays honestly without
                redrawing or inventing a replacement emblem.
              </p>
            </div>
            <div className="rounded-lg border border-blue-200 bg-kle-white px-4 py-2.5">
              <BrandMark />
            </div>
          </div>
        </Card>
      </section>

      {/* 2. Reusable Buttons */}
      <section aria-labelledby="buttons-heading" className="space-y-4">
        <SectionHeader
          title="Buttons"
          description="Keyboard focusable, single-line controls with accessible text contrast."
        />
        <Card padding="lg" className="space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary">Primary navy</Button>
            <Button variant="accent">Accent orange</Button>
            <Button variant="secondary">Secondary light blue</Button>
            <Button variant="outline">Outline</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger">Destructive</Button>
          </div>
          <div className="flex flex-wrap items-center gap-3 border-t border-kle-border-subtle pt-4">
            <Button size="sm">Small button</Button>
            <Button size="md">Medium button</Button>
            <Button size="lg">Large button</Button>
            <Button loading>Loading</Button>
            <Button disabled>Disabled</Button>
          </div>
        </Card>
      </section>

      {/* 3. Reusable Cards */}
      <section aria-labelledby="cards-heading" className="space-y-4">
        <SectionHeader
          title="Cards and unboxed metadata"
          description="Single-level hairline cards using typographic separators instead of pill capsules."
        />
        <ResponsiveGrid columns={3}>
          <Card surface="white" interactive>
            <CardHeader>
              <MetadataRow items={['Technical', 'KLE College', 'Illustrative']} />
              <CardTitle>Sample Event Card</CardTitle>
            </CardHeader>
            <CardDescription>
              Demonstrates title hierarchy, muted summary copy, and clean footer action alignment.
            </CardDescription>
            <CardFooter>
              <Button variant="outline" size="sm" onClick={() => setInfoDialogOpen(true)}>
                View details
              </Button>
            </CardFooter>
          </Card>

          <Card surface="lightBlue">
            <CardHeader>
              <MetadataRow items={['Placements', 'Aggregate Sample']} />
              <CardTitle>Highlighted Info Card</CardTitle>
            </CardHeader>
            <CardDescription>
              Light blue surface for calm emphasis without heavy drop shadows or left accent bars.
            </CardDescription>
          </Card>

          <Card surface="softGrey">
            <CardHeader>
              <MetadataRow items={['Guidelines', 'Stage 2']} />
              <CardTitle>Neutral Reference Card</CardTitle>
            </CardHeader>
            <CardDescription>
              Soft grey container suited for secondary reference notes inside white sections.
            </CardDescription>
          </Card>
        </ResponsiveGrid>
      </section>

      {/* 4. Form Controls */}
      <section aria-labelledby="forms-heading" className="space-y-4">
        <SectionHeader
          title="Form controls"
          description="Explicit labels, helper text, required indicators, and accessible validation errors."
        />
        <Card padding="lg">
          <form onSubmit={handleSampleSubmit} className="space-y-5" noValidate>
            <ResponsiveGrid columns={2}>
              <TextInput
                label="Sample title"
                placeholder="Enter a sample title"
                hint="Leave blank and submit to preview inline validation."
                required
                value={sampleTitle}
                onChange={(e) => setSampleTitle(e.target.value)}
                error={formError ?? undefined}
              />
              <SelectField
                label="Sample category"
                value={sampleCategory}
                onChange={(e) => setSampleCategory(e.target.value)}
                options={[
                  { value: 'technical', label: 'Technical events' },
                  { value: 'cultural', label: 'Cultural events' },
                  { value: 'placement', label: 'Placement information' },
                ]}
              />
            </ResponsiveGrid>

            <TextArea
              label="Sample description"
              placeholder="Write a short sample summary..."
              hint="Descriptive text uses clear line-height for readability."
              value={sampleSummary}
              onChange={(e) => setSampleSummary(e.target.value)}
            />

            <CheckboxField
              label="Confirm illustrative preview only"
              hint="This form does not submit to a backend or database."
              checked={sampleConfirm}
              onChange={(e) => setSampleConfirm(e.target.checked)}
            />

            {formSuccess && (
              <AlertBanner
                tone="success"
                title="Form validation succeeded"
                description="All required sample inputs passed client-side checks."
              />
            )}

            <div className="flex flex-wrap gap-3">
              <Button type="submit" variant="primary">
                Validate sample form
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setSampleTitle('');
                  setSampleSummary('');
                  setSampleConfirm(false);
                  setFormError(null);
                  setFormSuccess(false);
                }}
              >
                Reset
              </Button>
            </div>
          </form>
        </Card>
      </section>

      {/* 5. Dialogs */}
      <section aria-labelledby="dialogs-heading" className="space-y-4">
        <SectionHeader
          title="Accessible dialogs"
          description="Supports Escape to close, Tab focus trapping, and focus restoration on close."
        />
        <Card padding="lg" className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary" onClick={() => setInfoDialogOpen(true)}>
              Open information dialog
            </Button>
            <Button variant="outline" onClick={() => setConfirmDialogOpen(true)}>
              Open confirmation dialog
            </Button>
          </div>
          {confirmStatus && <AlertBanner tone="info" title={confirmStatus} />}
        </Card>
      </section>

      {/* 6. Feedback & UI States */}
      <section aria-labelledby="states-heading" className="space-y-4">
        <SectionHeader
          title="Loading, empty, success, and error states"
          description="Every state pairs colour with explicit icon and text copy."
        />
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="UI state previews">
          {(['loading', 'empty', 'success', 'error'] as const).map((state) => (
            <button
              key={state}
              type="button"
              role="tab"
              aria-selected={activeState === state}
              onClick={() => setActiveState(state)}
              className={`min-h-[38px] rounded-lg px-4 py-1.5 text-xs font-medium capitalize transition-colors ${
                activeState === state
                  ? 'bg-kle-navy text-kle-white'
                  : 'border border-kle-border bg-kle-white text-kle-navy hover:bg-kle-light-blue'
              }`}
            >
              {state}
            </button>
          ))}
        </div>

        {activeState === 'loading' && (
          <LoadingState
            label="Loading sample records..."
            description="Consistent accessible status feedback while awaiting responses."
          />
        )}
        {activeState === 'empty' && (
          <EmptyState
            title="No matching records"
            description="Shown when filters or searches return zero items."
            action={
              <Button variant="outline" size="sm" onClick={() => setActiveState('loading')}>
                Reset preview
              </Button>
            }
          />
        )}
        {activeState === 'success' && (
          <SuccessState
            title="Action completed"
            description="Confirms saved or validated sample actions clearly."
          />
        )}
        {activeState === 'error' && (
          <ErrorState
            title="Request could not be completed"
            description="Provides a clear explanation and an actionable retry control."
            onRetry={() => setActiveState('loading')}
          />
        )}

        <div className="grid gap-3 md:grid-cols-2">
          <AlertBanner tone="info" title="Information" description="Neutral guidance banner." />
          <AlertBanner tone="warning" title="Warning" description="Highlights pending items." />
        </div>
      </section>

      <Dialog
        open={infoDialogOpen}
        onClose={() => setInfoDialogOpen(false)}
        title="Sample Information Dialog"
        description="Keyboard focus stays trapped inside until closed."
        footer={
          <Button variant="primary" onClick={() => setInfoDialogOpen(false)}>
            Close
          </Button>
        }
      >
        <p>
          Press <kbd className="rounded border border-kle-border bg-kle-soft-grey px-1.5 py-0.5 font-mono text-xs">Esc</kbd>{' '}
          or click outside to close. Focus returns cleanly to the triggering button.
        </p>
      </Dialog>

      <ConfirmDialog
        open={confirmDialogOpen}
        onClose={() => setConfirmDialogOpen(false)}
        onConfirm={() => {
          setConfirmDialogOpen(false);
          setConfirmStatus('Sample confirmation accepted (no real data changed).');
        }}
        title="Confirm sample action"
        description="Use this reusable dialog for important or irreversible user actions."
        confirmLabel="Confirm action"
      />
    </div>
  );
}
