/**
 * Stage 13 Student AI Chatbot Router (MOCK GROUNDED PROVIDER — READ-ONLY).
 *
 * Security, Privacy & Grounding Rules:
 * - Available strictly to active logged-in STUDENT accounts (401 unauth, 403 non-student/inactive).
 * - Strictly READ-ONLY: zero mutating calls to events, registrations, shortlisting, placements,
 *   users, roles, branches, or notifications.
 * - Grounded ONLY in approved KLE Connect records:
 *     * events.listAllPublished()
 *     * placements.listPublishedDrives()
 *     * placements.listAllOutcomes() filtered strictly to ANONYMISED or dual-consent APPROVED_NAMED
 * - Clearly says when official information is unavailable — NEVER invents events, companies,
 *   salaries, dates, or placement results.
 * - Refuses prohibited workflow actions (approve events, register students, shortlist, modify
 *   placement results, admin actions) and refuses private data requests (marks, marksheets,
 *   personal contacts, home addresses, private student documents).
 * - Uses a deterministic mock response provider until an approved AI provider is configured.
 */

import { Router, type NextFunction, type Request, type Response } from 'express';
import type {
  EventRecord,
  PlacementDriveRecord,
  PlacementOutcomeRecord,
  RepositoryRegistry,
} from '../../repositories/interfaces.ts';
import { sendSuccess } from '../../shared/api-response.ts';
import { requireAuth } from '../../shared/auth.ts';
import { ForbiddenError, ValidationError } from '../../shared/errors.ts';
import {
  AccountStatus,
  DataSourceMode,
  OutcomeDisclosureStatus,
  UserRole,
} from '../../shared/types.ts';

export type ChatbotIntent =
  | 'PROHIBITED_ACTION'
  | 'PRIVACY_REFUSAL'
  | 'RESUME_GUIDANCE'
  | 'INTERVIEW_GUIDANCE'
  | 'EVENTS'
  | 'PLACEMENTS'
  | 'UNAVAILABLE'
  | 'GENERAL';

export interface ChatbotSourceRef {
  kind: 'EVENT' | 'PLACEMENT';
  id: string;
  title: string;
  branchName: string;
  href: string;
}

export interface ChatbotReply {
  reply: string;
  intent: ChatbotIntent;
  provider: 'MOCK_GROUNDED_ASSISTANT';
  grounded: boolean;
  refused: boolean;
  sources: ChatbotSourceRef[];
  timestamp: string;
}

export interface ChatbotProvider {
  answer(message: string): Promise<ChatbotReply>;
}

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'in', 'on', 'at', 'of', 'for', 'to', 'and', 'or',
  'by', 'with', 'about', 'me', 'my', 'i', 'you', 'can', 'could', 'please', 'tell', 'show', 'list',
  'what', 'when', 'where', 'which', 'who', 'how', 'any', 'all', 'find', 'get', 'give', 'there',
  'event', 'events', 'campus', 'kle', 'connect', 'approved', 'upcoming', 'published', 'official',
  'placement', 'placements', 'drive', 'drives', 'company', 'companies', 'result', 'results',
  'offer', 'offers', 'job', 'jobs', 'role', 'roles', 'info', 'information', 'details', 'detail',
  'available', 'branch', 'college', 'do', 'does', 'have', 'has', 'from', 'will', 'this', 'that',
  'hackathon', 'hackathons', 'technical', 'cultural', 'workshop', 'fest', 'seminar', 'competition',
  'venue', 'calendar', 'salary', 'stipend', 'package', 'ctc', 'hiring', 'recruiter', 'outcome',
  'outcomes', 'selected', 'hi', 'hello', 'hey', 'greetings', 'thanks', 'thank', 'help', 'ok',
  'okay', 'good', 'morning', 'afternoon', 'evening', 'bye',
]);

function sanitizeMessage(raw: string): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 500);
}

function extractKeywords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));
}

function matchesAllKeywords(haystack: string, keywords: string[]): boolean {
  const words = new Set(
    haystack
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, ' ')
      .split(/\s+/)
      .filter(Boolean),
  );
  return keywords.every((kw) => words.has(kw));
}

function isOutcomeAuthorisedForPublic(outcome: PlacementOutcomeRecord): boolean {
  if (outcome.disclosureStatus === OutcomeDisclosureStatus.ANONYMISED) {
    return true;
  }
  return (
    outcome.disclosureStatus === OutcomeDisclosureStatus.APPROVED_NAMED &&
    outcome.collegeAuthorised === true &&
    outcome.studentConsentGiven === true &&
    Boolean(outcome.studentDisplayName?.trim())
  );
}

function isActiveStudentOnly(req: Request): boolean {
  const principal = req.principal;
  if (!principal || principal.accountStatus !== AccountStatus.ACTIVE) {
    return false;
  }
  // Strict separation: chatbot is for logged-in students, separate from privileged admin roles.
  return principal.roles.every((assignment) => assignment.role === UserRole.STUDENT);
}

function requireActiveStudent(req: Request, _res: Response, next: NextFunction): void {
  if (!req.principal) {
    next(new ForbiddenError('Sign in with a student account to use the AI Chatbot.'));
    return;
  }
  if (req.principal.accountStatus !== AccountStatus.ACTIVE) {
    next(new ForbiddenError('Your student account must be active to use the AI Chatbot.'));
    return;
  }
  if (!isActiveStudentOnly(req)) {
    next(
      new ForbiddenError(
        'The Student AI Chatbot is restricted to logged-in student accounts and kept separate from administrative roles.',
      ),
    );
    return;
  }
  next();
}

function matchesProhibitedWorkflow(lower: string): boolean {
  const patterns = [
    /\b(approve|reject|publish|delete|remove|cancel)\b.*\b(event|proposal|submission|request)\b/,
    /\b(register|enroll|sign\s*up|submit\s+registration)\b.*\b(me|us|student|team|for)\b/,
    /\b(shortlist|select|mark\s+selected|mark\s+not\s+selected|submit\s+final\s+list)\b/,
    /\b(update|modify|edit|change|create|add|delete|post)\b.*\b(placement|drive|outcome|result|offer|branch|role|user)\b/,
    /\b(grant|assign|elevate|give\s+me)\b.*\b(admin|principal|professor|officer|role|permission|access)\b/,
    /\bapprove\s+my\s+(event|request|registration)\b/,
    /\bregister\s+me\b/,
    /\bshortlist\s+(me|my\s+team|students)\b/,
  ];
  return patterns.some((re) => re.test(lower));
}

function matchesPrivacyRequest(lower: string): boolean {
  const patterns = [
    /\b(marks|marksheet|marksheets|cgpa|gpa|grade|grades|transcript|scorecard)\b/,
    /\b(home\s+address|residential\s+address|personal\s+(phone|mobile|contact|number|email))\b/,
    /\b(aadhaar|pan\s+card|passport|private\s+document|private\s+record|student\s+document)\b/,
    /\b(unapproved|draft|rejected|pending|private)\b.*\b(events?|results?|outcomes?|drives?)\b/,
    /\b(other\s+student'?s?\s+registration|all\s+registrations|audit\s+log|password)\b/,
  ];
  return patterns.some((re) => re.test(lower));
}

function formatEventDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toUTCString().replace(' GMT', ' UTC');
}

function createMockGroundedProvider(repositories: RepositoryRegistry): ChatbotProvider {
  return {
    async answer(rawMessage: string): Promise<ChatbotReply> {
      const now = new Date().toISOString();
      const lower = rawMessage.toLowerCase();

      // 1. Refuse prohibited official workflow / administrative actions
      if (matchesProhibitedWorkflow(lower)) {
        return {
          reply:
            'I cannot perform that action. I am a read-only student guidance assistant with no authority to approve or edit events, register students or teams, shortlist applicants, submit final lists, modify placement drives or results, or change user roles. Please use the official KLE Connect pages (Event Details to register, or wait for your home college and Principal to review submissions).',
          intent: 'PROHIBITED_ACTION',
          provider: 'MOCK_GROUNDED_ASSISTANT',
          grounded: true,
          refused: true,
          sources: [],
          timestamp: now,
        };
      }

      // 2. Refuse private student data / unapproved record requests
      if (matchesPrivacyRequest(lower)) {
        return {
          reply:
            'I cannot share private or unapproved information such as marks, marksheets, personal contact details, home addresses, private student documents, draft/rejected events, or non-consented placement records. I can only summarise approved KLE Connect events and authorised placement information.',
          intent: 'PRIVACY_REFUSAL',
          provider: 'MOCK_GROUNDED_ASSISTANT',
          grounded: true,
          refused: true,
          sources: [],
          timestamp: now,
        };
      }

      // 3. Resume guidance
      if (/\b(resume|cv|portfolio|cover\s+letter)\b/.test(lower)) {
        return {
          reply:
            'General resume guidance (not an official KLE placement rule):\n' +
            '1. Keep your layout clean and one page long with clear sections (Education, Projects, Skills, Internships/Activities).\n' +
            '2. Start project bullets with strong action verbs and describe the tool used, problem solved, and measurable outcome.\n' +
            '3. Tailor highlighted skills to match the published job role and eligibility criteria on the Placements page.\n' +
            '4. List verified technical skills only—be ready to explain everything you include during interviews.\n' +
            '5. Proofread carefully for spelling, formatting consistency, and working project links.',
          intent: 'RESUME_GUIDANCE',
          provider: 'MOCK_GROUNDED_ASSISTANT',
          grounded: true,
          refused: false,
          sources: [],
          timestamp: now,
        };
      }

      // 4. Interview guidance
      if (/\b(interview|hr\s+round|technical\s+round|aptitude|screening|prepare|prep)\b/.test(lower)) {
        return {
          reply:
            'General interview preparation guidance (not an official company guarantee):\n' +
            '1. Review core fundamentals relevant to the target role (data structures, databases, networking, or domain basics).\n' +
            '2. Practise explaining 2–3 key projects clearly: goal, your specific contribution, challenges faced, and final result.\n' +
            '3. Use the STAR structure (Situation, Task, Action, Result) for behavioural and HR questions.\n' +
            '4. Ask clarifying questions before solving technical problems and walk through your reasoning step by step.\n' +
            '5. Check the official hiring stages for each approved drive on the Placements page for company-specific details.',
          intent: 'INTERVIEW_GUIDANCE',
          provider: 'MOCK_GROUNDED_ASSISTANT',
          grounded: true,
          refused: false,
          sources: [],
          timestamp: now,
        };
      }

      const [colleges, publishedEvents, publishedDrives, allOutcomes] = await Promise.all([
        repositories.colleges.listActive(),
        repositories.events.listAllPublished(),
        repositories.placements.listPublishedDrives(),
        repositories.placements.listAllOutcomes(),
      ]);
      const collegeNames = new Map(colleges.map((c) => [c.collegeId, c.shortName]));
      const authorisedOutcomes = allOutcomes.filter(isOutcomeAuthorisedForPublic);
      const keywords = extractKeywords(rawMessage);

      const asksEvents = /\b(event|events|hackathon|hackathons|technical|cultural|workshop|fest|venue|calendar|seminar|competition)\b/.test(lower);
      const asksPlacements = /\b(placement|placements|drive|drives|company|companies|salary|stipend|package|ctc|offer|offers|hiring|recruiter|outcome|outcomes|selected)\b/.test(lower);

      // 5. Placement queries grounded strictly in approved drives & authorised outcomes
      if (asksPlacements && !asksEvents) {
        const matchedDrives: PlacementDriveRecord[] =
          keywords.length === 0
            ? publishedDrives
            : publishedDrives.filter((d) => {
                const branch = collegeNames.get(d.hostCollegeId) ?? d.hostCollegeId;
                const haystack = `${d.companyName} ${d.roleTitle} ${d.roleDescription} ${d.eligibilityDetails ?? ''} ${branch}`;
                return matchesAllKeywords(haystack, keywords);
              });

        const matchedOutcomes: PlacementOutcomeRecord[] =
          keywords.length === 0
            ? authorisedOutcomes
            : authorisedOutcomes.filter((o) => {
                const branch = collegeNames.get(o.collegeId) ?? o.collegeId;
                const haystack = `${o.companyName} ${o.roleTitle} ${branch} ${o.outcomeType}`;
                return matchesAllKeywords(haystack, keywords);
              });

        if (matchedDrives.length === 0 && matchedOutcomes.length === 0) {
          return {
            reply:
              'I could not find that official placement information in the currently approved KLE Connect records. Please check the Placements page later once the Placement Officer publishes verified updates.',
            intent: 'UNAVAILABLE',
            provider: 'MOCK_GROUNDED_ASSISTANT',
            grounded: true,
            refused: false,
            sources: [],
            timestamp: now,
          };
        }

        const lines: string[] = [
          'Here is what is available in currently approved KLE Connect placement records (mock data):',
        ];
        const sources: ChatbotSourceRef[] = [];

        for (const drive of matchedDrives.slice(0, 4)) {
          const branch = collegeNames.get(drive.hostCollegeId) ?? drive.hostCollegeId;
          lines.push(
            `- ${drive.companyName} — ${drive.roleTitle} (${branch}) | Eligibility: ${drive.eligibilityDetails ?? 'Pending official update'}${drive.compensationDetails ? ` | Salary/Stipend: ${drive.compensationDetails}` : ''} | Status: ${drive.driveStatus}.`,
          );
          sources.push({
            kind: 'PLACEMENT',
            id: drive.driveId,
            title: `${drive.companyName} — ${drive.roleTitle}`,
            branchName: branch,
            href: `/placements/${encodeURIComponent(drive.driveId)}`,
          });
        }

        if (matchedOutcomes.length > 0) {
          lines.push('Authorised placement outcomes:');
          for (const outcome of matchedOutcomes.slice(0, 4)) {
            const branch = collegeNames.get(outcome.collegeId) ?? outcome.collegeId;
            if (
              outcome.disclosureStatus === OutcomeDisclosureStatus.APPROVED_NAMED &&
              outcome.studentDisplayName
            ) {
              lines.push(
                `- ${outcome.studentDisplayName} (${outcome.studentBranch}, ${outcome.studentCourse}) — ${outcome.companyName} (consent-verified).`,
              );
            } else {
              lines.push(
                `- ${outcome.companyName} — ${outcome.roleTitle} (${branch}, Batch ${outcome.batchYear}): ${outcome.outcomeType}: ${outcome.aggregateCount} (aggregate/anonymised).`,
              );
            }
          }
        }

        return {
          reply: lines.join('\n'),
          intent: 'PLACEMENTS',
          provider: 'MOCK_GROUNDED_ASSISTANT',
          grounded: true,
          refused: false,
          sources,
          timestamp: now,
        };
      }

      // 6. Event queries grounded strictly in published/approved events
      if (asksEvents || (!asksPlacements && keywords.length > 0)) {
        const categoryTerms = ['hackathon', 'technical', 'cultural'].filter((term) =>
          new RegExp(`\\b${term}s?\\b`).test(lower),
        );
        const categoryFiltered =
          categoryTerms.length === 0
            ? publishedEvents
            : publishedEvents.filter((evt) => {
                const haystack = `${evt.title} ${evt.eventType} ${evt.category}`.toLowerCase();
                return categoryTerms.some((term) => haystack.includes(term));
              });
        const matchedEvents: EventRecord[] =
          keywords.length === 0
            ? categoryFiltered
            : categoryFiltered.filter((evt) => {
                const branch = collegeNames.get(evt.hostCollegeId) ?? evt.hostCollegeId;
                const haystack = `${evt.title} ${evt.eventType} ${evt.category} ${evt.venue} ${evt.description} ${evt.eligibilityText} ${branch}`;
                return matchesAllKeywords(haystack, keywords);
              });

        if (matchedEvents.length > 0) {
          const lines: string[] = [
            'Here are the matching approved KLE Connect events (mock data):',
          ];
          const sources: ChatbotSourceRef[] = [];
          for (const evt of matchedEvents.slice(0, 5)) {
            const branch = collegeNames.get(evt.hostCollegeId) ?? evt.hostCollegeId;
            lines.push(
              `- ${evt.title} (${evt.eventType}) | Organising college: ${branch} | Venue: ${evt.venue} | Date: ${formatEventDate(evt.startAt)} | Eligibility: ${evt.eligibilityText}.`,
            );
            sources.push({
              kind: 'EVENT',
              id: evt.eventId,
              title: evt.title,
              branchName: branch,
              href: `/events/${encodeURIComponent(evt.eventId)}`,
            });
          }
          return {
            reply: lines.join('\n'),
            intent: 'EVENTS',
            provider: 'MOCK_GROUNDED_ASSISTANT',
            grounded: true,
            refused: false,
            sources,
            timestamp: now,
          };
        }

        if (asksEvents || keywords.length > 0) {
          // Check if the keyword matches an approved placement drive before returning unavailable
          const fallbackDrives = publishedDrives.filter((d) => {
            const branch = collegeNames.get(d.hostCollegeId) ?? d.hostCollegeId;
            const haystack = `${d.companyName} ${d.roleTitle} ${branch}`;
            return keywords.length > 0 && matchesAllKeywords(haystack, keywords);
          });
          if (fallbackDrives.length > 0) {
            const sources = fallbackDrives.slice(0, 4).map((drive) => {
              const branch = collegeNames.get(drive.hostCollegeId) ?? drive.hostCollegeId;
              return {
                kind: 'PLACEMENT' as const,
                id: drive.driveId,
                title: `${drive.companyName} — ${drive.roleTitle}`,
                branchName: branch,
                href: `/placements/${encodeURIComponent(drive.driveId)}`,
              };
            });
            return {
              reply: [
                'I found matching approved placement records:',
                ...fallbackDrives.slice(0, 4).map((d) => {
                  const branch = collegeNames.get(d.hostCollegeId) ?? d.hostCollegeId;
                  return `- ${d.companyName} — ${d.roleTitle} (${branch}) | Status: ${d.driveStatus}.`;
                }),
              ].join('\n'),
              intent: 'PLACEMENTS',
              provider: 'MOCK_GROUNDED_ASSISTANT',
              grounded: true,
              refused: false,
              sources,
              timestamp: now,
            };
          }

          return {
            reply:
              'I could not find that official information in the currently approved KLE Connect event or placement records. I cannot invent events, dates, or placement results—please check the Events, Event Calendar, or Placements pages for official updates.',
            intent: 'UNAVAILABLE',
            provider: 'MOCK_GROUNDED_ASSISTANT',
            grounded: true,
            refused: false,
            sources: [],
            timestamp: now,
          };
        }
      }

      // 7. General KLE Connect guidance
      return {
        reply:
          'I am the KLE Connect Student Assistant (mock read-only provider). I can help you with:\n' +
          '• Approved KLE Connect events (dates, organising branch, venue, eligibility)\n' +
          '• Approved placement drives and authorised placement outcomes\n' +
          '• General resume and interview preparation guidance\n' +
          'I cannot approve events, register students, shortlist applicants, modify placement records, or access private data.',
        intent: 'GENERAL',
        provider: 'MOCK_GROUNDED_ASSISTANT',
        grounded: true,
        refused: false,
        sources: [],
        timestamp: now,
      };
    },
  };
}

export function createChatbotRouter(
  repositories: RepositoryRegistry,
  dataSourceMode: DataSourceMode,
  customProvider?: ChatbotProvider,
): Router {
  const router = Router();
  const provider = customProvider ?? createMockGroundedProvider(repositories);

  router.get(
    '/status',
    requireAuth,
    requireActiveStudent,
    (req: Request, res: Response) => {
      sendSuccess(
        req,
        res,
        {
          available: true,
          provider: 'MOCK_GROUNDED_ASSISTANT',
          readOnly: true,
          isSimulated: true,
          capabilities: [
            'Approved event lookup',
            'Approved placement lookup',
            'Resume guidance',
            'Interview guidance',
            'General KLE Connect questions',
          ],
          prohibitedActions: [
            'Approve or edit events',
            'Register students or teams',
            'Shortlist applicants or submit final lists',
            'Modify placement drives or results',
            'Access private student records or admin controls',
          ],
        },
        dataSourceMode,
      );
    },
  );

  router.post(
    '/message',
    requireAuth,
    requireActiveStudent,
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const body = (req.body ?? {}) as Record<string, unknown>;
        const rawMessage = typeof body.message === 'string' ? sanitizeMessage(body.message) : '';
        if (rawMessage.length < 2) {
          throw new ValidationError('Please enter a question (at least 2 characters).', {
            message: 'Enter a question to ask the assistant.',
          });
        }
        const reply = await provider.answer(rawMessage);
        sendSuccess(req, res, reply, dataSourceMode);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
