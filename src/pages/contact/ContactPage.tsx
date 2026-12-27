import { CalendarDays, Clock, Mail, MapPin, Phone, Send } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useRouter } from '../../app/RouterContext.tsx';
import {
  CONTACT_LIMITS,
  ContactValidationError,
  submitSupportInquiryMock,
  validateContactForm,
  type ContactFieldErrors,
  type ContactFormInput,
  type ContactSubmissionReceipt,
} from '../../modules/contact/supportApi.ts';
import { CLIENT_CONFIG, type OfficialSupportContact } from '../../shared/config/index.ts';
import {
  AlertBanner,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  PageHeader,
  SuccessState,
  TextArea,
  TextInput,
} from '../../shared/ui/index.ts';

const INITIAL_FORM: ContactFormInput = {
  name: '',
  email: '',
  subject: '',
  message: '',
};

function hasOfficialContact(contact: OfficialSupportContact | null): contact is OfficialSupportContact {
  if (!contact) {
    return false;
  }
  return Boolean(
    contact.email?.trim() ||
      contact.phone?.trim() ||
      contact.officeHours?.trim() ||
      contact.officeAddress?.trim(),
  );
}

export function ContactPage() {
  const { navigate } = useRouter();
  const supportContact = CLIENT_CONFIG.officialSupportContact;
  const showOfficialContact = hasOfficialContact(supportContact);

  const [form, setForm] = useState<ContactFormInput>(INITIAL_FORM);
  const [errors, setErrors] = useState<ContactFieldErrors>({});
  const [submitState, setSubmitState] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ContactSubmissionReceipt | null>(null);

  const isDirty = Boolean(form.name || form.email || form.subject || form.message);

  function updateField<K extends keyof ContactFormInput>(field: K, value: ContactFormInput[K]) {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    if (submitState === 'error') {
      setSubmitState('idle');
      setSubmitError(null);
    }
  }

  function handleReset() {
    setForm(INITIAL_FORM);
    setErrors({});
    setSubmitError(null);
    setReceipt(null);
    setSubmitState('idle');
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fieldErrors = validateContactForm(form);
    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors);
      setSubmitState('error');
      setSubmitError('Please fix the highlighted fields and try again.');
      return;
    }

    setErrors({});
    setSubmitError(null);
    setSubmitState('submitting');

    try {
      const confirmation = await submitSupportInquiryMock(form);
      setReceipt(confirmation);
      setSubmitState('success');
      setForm(INITIAL_FORM);
    } catch (err) {
      if (err instanceof ContactValidationError) {
        setErrors(err.fieldErrors);
        setSubmitError(err.message);
      } else {
        setSubmitError(
          err instanceof Error
            ? err.message
            : 'Unable to submit your enquiry right now. Please try again.',
        );
      }
      setSubmitState('error');
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Contact & Support"
        description="View verified website support details when supplied or send a general platform enquiry."
      />

      <AlertBanner
        tone="info"
        title="Mock support submission interface"
        description="This contact form is simulated until backend support integration is configured. Messages are not emailed externally and are completely separate from event registration."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Official Support Contact Information */}
        <div className="space-y-5 lg:col-span-1">
          <Card padding="md" className="space-y-4">
            <CardHeader className="space-y-1">
              <CardTitle>Official support contact</CardTitle>
              <CardDescription>
                Published only after verified KLE support details are supplied.
              </CardDescription>
            </CardHeader>

            {showOfficialContact ? (
              <dl className="space-y-3 text-sm text-kle-slate">
                {supportContact.email?.trim() && (
                  <div className="flex items-start gap-2.5">
                    <Mail className="mt-0.5 h-4 w-4 shrink-0 text-kle-navy" aria-hidden="true" />
                    <div className="min-w-0">
                      <dt className="text-xs font-medium text-kle-muted">Support email</dt>
                      <dd className="break-words font-medium text-kle-navy">
                        {supportContact.email.trim()}
                      </dd>
                    </div>
                  </div>
                )}
                {supportContact.phone?.trim() && (
                  <div className="flex items-start gap-2.5">
                    <Phone className="mt-0.5 h-4 w-4 shrink-0 text-kle-navy" aria-hidden="true" />
                    <div className="min-w-0">
                      <dt className="text-xs font-medium text-kle-muted">Support phone</dt>
                      <dd className="font-medium text-kle-navy">{supportContact.phone.trim()}</dd>
                    </div>
                  </div>
                )}
                {supportContact.officeHours?.trim() && (
                  <div className="flex items-start gap-2.5">
                    <Clock className="mt-0.5 h-4 w-4 shrink-0 text-kle-navy" aria-hidden="true" />
                    <div className="min-w-0">
                      <dt className="text-xs font-medium text-kle-muted">Support hours</dt>
                      <dd>{supportContact.officeHours.trim()}</dd>
                    </div>
                  </div>
                )}
                {supportContact.officeAddress?.trim() && (
                  <div className="flex items-start gap-2.5">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-kle-navy" aria-hidden="true" />
                    <div className="min-w-0">
                      <dt className="text-xs font-medium text-kle-muted">Office location</dt>
                      <dd>{supportContact.officeAddress.trim()}</dd>
                    </div>
                  </div>
                )}
              </dl>
            ) : (
              <EmptyState
                title="Official details not yet supplied"
                description="Verified KLE Connect website support email, phone, and office hours are pending stakeholder confirmation and will not be invented."
              />
            )}
          </Card>

          <Card padding="md" className="space-y-3">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-kle-light-blue text-kle-navy">
                <CalendarDays className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 space-y-1">
                <h2 className="text-sm font-semibold text-kle-navy">Looking to register for an event?</h2>
                <p className="text-xs leading-relaxed text-kle-muted">
                  This support form does not register you or your team for any event. Please open the
                  event&apos;s details page to submit an eligible registration or view organiser contact
                  information.
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full"
              onClick={() => navigate('/events')}
            >
              Go to Events
            </Button>
          </Card>
        </div>

        {/* Support Form */}
        <Card padding="lg" className="lg:col-span-2">
          {submitState === 'success' && receipt ? (
            <SuccessState
              title="Enquiry received (simulated)"
              description={`Your mock support enquiry "${receipt.subject}" has been recorded with reference ${receipt.referenceId}. No email was sent because backend support integration is not yet connected.`}
              action={
                <Button type="button" variant="primary" size="sm" onClick={handleReset}>
                  Send another enquiry
                </Button>
              }
            />
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-5">
              <CardHeader className="space-y-1">
                <CardTitle>Send a website support enquiry</CardTitle>
                <CardDescription>
                  Use this form for general KLE Connect questions or technical issues. It is separate
                  from event registration.
                </CardDescription>
              </CardHeader>

              {submitState === 'error' && submitError && (
                <AlertBanner tone="error" title="Please check your enquiry" description={submitError} />
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TextInput
                  label="Name"
                  name="name"
                  autoComplete="name"
                  placeholder="Enter your full name"
                  value={form.name}
                  maxLength={CONTACT_LIMITS.nameMax}
                  onChange={(e) => updateField('name', e.target.value)}
                  error={errors.name}
                  disabled={submitState === 'submitting'}
                  required
                />
                <TextInput
                  label="Email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="Enter your email address"
                  value={form.email}
                  maxLength={CONTACT_LIMITS.emailMax}
                  onChange={(e) => updateField('email', e.target.value)}
                  error={errors.email}
                  disabled={submitState === 'submitting'}
                  required
                />
              </div>

              <TextInput
                label="Subject"
                name="subject"
                placeholder="Brief summary of your enquiry"
                value={form.subject}
                maxLength={CONTACT_LIMITS.subjectMax}
                onChange={(e) => updateField('subject', e.target.value)}
                error={errors.subject}
                disabled={submitState === 'submitting'}
                required
              />

              <TextArea
                label="Message"
                name="message"
                rows={5}
                placeholder="Describe how KLE Connect support can help you"
                value={form.message}
                maxLength={CONTACT_LIMITS.messageMax}
                hint={`${form.message.length} / ${CONTACT_LIMITS.messageMax} characters`}
                onChange={(e) => updateField('message', e.target.value)}
                error={errors.message}
                disabled={submitState === 'submitting'}
                required
              />

              <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:items-center sm:justify-end">
                {isDirty && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleReset}
                    disabled={submitState === 'submitting'}
                  >
                    Clear form
                  </Button>
                )}
                <Button
                  type="submit"
                  variant="primary"
                  loading={submitState === 'submitting'}
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span>{submitState === 'submitting' ? 'Submitting...' : 'Submit enquiry'}</span>
                </Button>
              </div>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
