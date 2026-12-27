/**
 * Stage 14 — Contact & Support Form Validation and Mock Submission Interface.
 *
 * Scope & Boundaries:
 * - Strictly separate from event registration and placement applications.
 * - Uses a simulated client-side submission interface until backend support integration is approved.
 * - Never sends inquiries to an invented email address or external messaging provider.
 */

export interface ContactFormInput {
  name: string;
  email: string;
  subject: string;
  message: string;
}

export type ContactFieldErrors = Partial<Record<keyof ContactFormInput, string>>;

export interface ContactSubmissionReceipt {
  referenceId: string;
  submittedAt: string;
  name: string;
  email: string;
  subject: string;
  isSimulated: true;
  channel: 'MOCK_SUPPORT_INTERFACE';
}

export const CONTACT_LIMITS = {
  nameMin: 2,
  nameMax: 100,
  emailMax: 160,
  subjectMin: 3,
  subjectMax: 140,
  messageMin: 10,
  messageMax: 2000,
} as const;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateContactForm(input: ContactFormInput): ContactFieldErrors {
  const errors: ContactFieldErrors = {};
  const name = input.name.trim();
  const email = input.email.trim();
  const subject = input.subject.trim();
  const message = input.message.trim();

  if (name.length === 0) {
    errors.name = 'Please enter your name.';
  } else if (name.length < CONTACT_LIMITS.nameMin) {
    errors.name = `Name must be at least ${CONTACT_LIMITS.nameMin} characters.`;
  } else if (name.length > CONTACT_LIMITS.nameMax) {
    errors.name = `Name must be ${CONTACT_LIMITS.nameMax} characters or fewer.`;
  }

  if (email.length === 0) {
    errors.email = 'Please enter your email address.';
  } else if (email.length > CONTACT_LIMITS.emailMax) {
    errors.email = `Email must be ${CONTACT_LIMITS.emailMax} characters or fewer.`;
  } else if (!EMAIL_PATTERN.test(email)) {
    errors.email = 'Please enter a valid email address.';
  }

  if (subject.length === 0) {
    errors.subject = 'Please enter a subject for your enquiry.';
  } else if (subject.length < CONTACT_LIMITS.subjectMin) {
    errors.subject = `Subject must be at least ${CONTACT_LIMITS.subjectMin} characters.`;
  } else if (subject.length > CONTACT_LIMITS.subjectMax) {
    errors.subject = `Subject must be ${CONTACT_LIMITS.subjectMax} characters or fewer.`;
  }

  if (message.length === 0) {
    errors.message = 'Please enter your message.';
  } else if (message.length < CONTACT_LIMITS.messageMin) {
    errors.message = `Message must be at least ${CONTACT_LIMITS.messageMin} characters.`;
  } else if (message.length > CONTACT_LIMITS.messageMax) {
    errors.message = `Message must be ${CONTACT_LIMITS.messageMax} characters or fewer.`;
  }

  return errors;
}

export class ContactValidationError extends Error {
  readonly fieldErrors: ContactFieldErrors;

  constructor(fieldErrors: ContactFieldErrors) {
    super('Please correct the highlighted fields before submitting your enquiry.');
    this.name = 'ContactValidationError';
    this.fieldErrors = fieldErrors;
  }
}

let mockCounter = 0;

/**
 * Simulated support submission interface.
 * Replace this implementation when an approved backend support API is configured.
 */
export async function submitSupportInquiryMock(
  input: ContactFormInput,
  options: { delayMs?: number } = {},
): Promise<ContactSubmissionReceipt> {
  const fieldErrors = validateContactForm(input);
  if (Object.keys(fieldErrors).length > 0) {
    throw new ContactValidationError(fieldErrors);
  }

  const delayMs = options.delayMs ?? 250;
  if (delayMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }

  mockCounter += 1;
  const suffix = String(mockCounter).padStart(4, '0');
  const timeStamp = Date.now().toString(36).toUpperCase().slice(-4);

  return {
    referenceId: `SUP-MOCK-${timeStamp}${suffix}`,
    submittedAt: new Date().toISOString(),
    name: input.name.trim(),
    email: input.email.trim(),
    subject: input.subject.trim(),
    isSimulated: true,
    channel: 'MOCK_SUPPORT_INTERFACE',
  };
}
