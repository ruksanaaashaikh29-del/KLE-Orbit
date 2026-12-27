import { useState, type FormEvent } from 'react';
import { useRouter } from '../../app/RouterContext.tsx';
import { useAuth } from '../../modules/identity/AuthContext.tsx';
import { ApiClientError } from '../../shared/api/client.ts';
import {
  AlertBanner,
  Button,
  Card,
  PageHeader,
  ResponsiveGrid,
  TextInput,
} from '../../shared/ui/index.ts';

/**
 * Student Sign Up — strictly the 5 confirmed fields (no branch selector):
 * Full name, Unique college registration number, Course, Email, Password.
 */
export function StudentSignupPage() {
  const { navigate } = useRouter();
  const { signupStudent } = useAuth();
  const [fullName, setFullName] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [course, setCourse] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});
    setSubmitting(true);

    try {
      await signupStudent({
        fullName,
        registrationNumber,
        course,
        email,
        password,
      });
      navigate('/dashboard/student');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setFormError(err.message);
        setFieldErrors(err.details ?? {});
      } else {
        setFormError('Registration failed. Please check your entries and try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        title="Student Sign Up"
        description="Create your student account for KLE Connect using your unique college registration number. Event registrations remain separate from account signup."
      />

      <AlertBanner
        tone="warning"
        title="Demonstration mode — do not enter real personal information"
        description="Accounts are stored in temporary server memory only until a real database and identity provider are connected. Use fictional test details only. Duplicate registration numbers are automatically blocked."
      />

      <Card padding="lg">
        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          <ResponsiveGrid columns={2}>
            <TextInput
              label="Full name"
              autoComplete="name"
              placeholder="Enter your full name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              error={fieldErrors.fullName}
            />
            <TextInput
              label="Unique college registration number"
              placeholder="e.g. KLE2024CS042"
              hint="Must be unique across KLE College."
              required
              value={registrationNumber}
              onChange={(e) => setRegistrationNumber(e.target.value)}
              error={fieldErrors.registrationNumber}
            />
            <TextInput
              label="Course"
              placeholder="e.g. B.E. Computer Science"
              required
              value={course}
              onChange={(e) => setCourse(e.target.value)}
              error={fieldErrors.course}
            />
            <TextInput
              label="Email"
              type="email"
              autoComplete="email"
              placeholder="student@kle-sample.edu"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={fieldErrors.email}
            />
            <div className="sm:col-span-2">
              <TextInput
                label="Password"
                type="password"
                autoComplete="new-password"
                placeholder="Minimum 8 characters"
                hint="Passwords are salted and hashed in the mock server."
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={fieldErrors.password}
              />
            </div>
          </ResponsiveGrid>

          {formError && <AlertBanner tone="error" title="Could not register" description={formError} />}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Button type="submit" variant="accent" size="lg" loading={submitting}>
              Create student account
            </Button>
            <Button variant="outline" size="lg" onClick={() => navigate('/login/student')}>
              Already registered? Sign in
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
