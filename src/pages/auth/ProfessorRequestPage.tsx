import { useState, type FormEvent } from 'react';
import { useRouter } from '../../app/RouterContext.tsx';
import { redeemProfessorInvitationApi } from '../../modules/identity/api.ts';
import { ApiClientError } from '../../shared/api/client.ts';
import {
  AlertBanner,
  Button,
  Card,
  PageHeader,
  ResponsiveGrid,
  SuccessState,
  TextInput,
} from '../../shared/ui/index.ts';

/**
 * Professor Create Account onboarding via Principal-issued single-use invitation code.
 * Fields: Full name, Official email, Staff ID (optional), Invitation code, Personal password.
 */
export function ProfessorRequestPage() {
  const { navigate } = useRouter();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [staffId, setStaffId] = useState('');
  const [invitationCode, setInvitationCode] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ accountStatus: string; message: string } | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});
    setSubmitting(true);

    try {
      const response = await redeemProfessorInvitationApi({
        fullName,
        email,
        staffId: staffId.trim() || undefined,
        invitationCode,
        password,
      });
      setResult({ accountStatus: response.accountStatus, message: response.message });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setFormError(err.message);
        setFieldErrors(err.details ?? {});
      } else {
        setFormError('Unable to verify invitation code. Please check your entries.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (result) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <PageHeader
          title="Professor Account Submitted"
          description="Your single-use invitation code has been validated and marked Redeemed."
        />
        <SuccessState
          title={
            result.accountStatus === 'PENDING'
              ? 'Status: Pending Principal approval'
              : 'Account activated!'
          }
          description={result.message}
          action={
            <Button variant="primary" onClick={() => navigate('/login/professor')}>
              Return to Professor Sign In
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        title="Create Professor Account"
        description="Enter the single-use invitation code issued by the Principal along with your official details to create your account."
      />

      <AlertBanner
        tone="info"
        title="Demo unused invitation code"
        description="Name: Dr. Rajesh Patil · Official email: rajesh.patil@kle-sample.edu · Invitation code: KLE-INV-ALPHA1 (single-use; cannot be reused). Expired/revoked/redeemed codes are automatically rejected."
      />

      <Card padding="lg">
        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          <ResponsiveGrid columns={2}>
            <TextInput
              label="Full name"
              autoComplete="name"
              placeholder="Dr. Rajesh Patil"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              error={fieldErrors.fullName}
            />
            <TextInput
              label="Official email"
              type="email"
              autoComplete="email"
              placeholder="rajesh.patil@kle-sample.edu"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={fieldErrors.email}
            />
            <TextInput
              label="Staff ID (optional)"
              placeholder="e.g. KLE-FAC-112"
              value={staffId}
              onChange={(e) => setStaffId(e.target.value)}
              error={fieldErrors.staffId}
            />
            <TextInput
              label="Invitation code"
              placeholder="e.g. KLE-INV-ALPHA1"
              hint="Single-use code issued individually by the Principal."
              required
              value={invitationCode}
              onChange={(e) => setInvitationCode(e.target.value)}
              error={fieldErrors.invitationCode}
            />
            <div className="sm:col-span-2">
              <TextInput
                label="Create personal password"
                type="password"
                autoComplete="new-password"
                placeholder="Minimum 8 characters"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={fieldErrors.password}
              />
            </div>
          </ResponsiveGrid>

          {formError && (
            <AlertBanner tone="error" title="Could not create account" description={formError} />
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Button type="submit" variant="primary" size="lg" loading={submitting}>
              Verify Code &amp; Create Account
            </Button>
            <Button variant="outline" size="lg" onClick={() => navigate('/login/professor')}>
              Back to Sign In
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
