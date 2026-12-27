# Product Requirements Document (PRD)

| Document field | Value |
|---|---|
| Project | KLE Campus Events and Placement Information Platform |
| Document ID | KLE-PRD-001 |
| Version | 1.0 — Draft for review |
| Status | Product scope baseline |
| Audience | KLE students, college representatives, teachers, administrators, product and development teams |

## 1. Product summary

The KLE Campus Events and Placement Information Platform is a restricted, multi-college information portal for the KLE ecosystem. It centralises verified information about events conducted by different KLE colleges and placement opportunities available to KLE students.

The platform addresses fragmented communication through WhatsApp groups, local notices and separate college channels. Students should be able to discover what is happening across participating KLE colleges without depending on forwarded messages.

**The first release is an information platform. It is not an event registration, application, payment or participant-management system.**

## 2. Problem statement

- Event information is distributed through multiple WhatsApp groups and college channels.
- Students may not hear about events conducted by another KLE college.
- Event details, dates, venue, event type and eligibility can be difficult to find later.
- Placement-drive information is scattered and difficult to compare.
- Placement outcomes across branches are not centrally discoverable.
- Teachers and authorised representatives need a consistent way to publish information.

## 3. Product vision

Create one trusted KLE-wide information source where authorised KLE users can publish and discover campus events and placement information across participating KLE colleges.

## 4. Goals and success measures

### Goals
1. Centralise event announcements from participating KLE colleges.
2. Help students understand event details and participation eligibility.
3. Make placement-drive stages and company information easier to understand.
4. Show verified placement outcomes by company and college/branch.
5. Reduce dependence on fragmented communication channels.
6. Provide AI assistance grounded in approved platform information.

### Suggested measures
- Number of participating KLE colleges.
- Number of active authorised publishers.
- Number of verified events and placement records.
- Percentage of records with complete required details.
- Time between submission and publication.
- Student visits and searches.
- AI answer usefulness and unanswered-question rate.
- Number of outdated or corrected announcements.

Targets must be agreed with KLE stakeholders before launch.

## 5. Users and roles

| Role | Main responsibility |
|---|---|
| Student | Discover events and placement information; use the AI assistants |
| College club representative | Submit technical or cultural event information for their authorised college/category |
| Placement cell representative | Submit placement-drive and placement-outcome information |
| Teacher / faculty representative | View information; publish only if explicitly granted a publisher role |
| Super administrator | Manage colleges, roles, approvals, corrections and platform-wide settings |

A person may hold more than one role, but permissions must be explicitly assigned. A teacher is not automatically an administrator.

## 6. Product scope

### 6.1 In scope — first release

**Campus events**
- Technical events: hackathons, coding competitions, workshops, seminars and related activities.
- Cultural events: festivals, performances, competitions and cultural activities.
- Events from multiple participating KLE colleges.
- Event title, poster, description, date/time, venue, host college, event type, eligibility and organiser contact.
- Event status such as upcoming, ongoing, completed, cancelled or postponed.
- Important announcements and a chronological upcoming-events view.
- Separate technical and cultural category pages.

**Placement information**
- Company and placement-drive information.
- Pre-placement information: role, job description, work culture and compensation details when officially available.
- Screening/assessment stages: aptitude, coding or other assessments.
- Interview stages: technical, HR and other stated rounds.
- Offer outcomes: selected, internship or other verified outcome.
- Placement records by company, role, student and KLE college/branch, subject to privacy approval.
- Placement information pages and a dedicated Placement AI Assistant.

**Platform**
- KLE-restricted access for students, colleges and teachers.
- Official student roster as the source for student identity attributes.
- Role-based publishing permissions.
- Manual event/placement entry.
- AI-assisted extraction from uploaded event posters and PDFs.
- Human verification before publication.
- Homepage with important-announcement slider, upcoming events and separate category sections.
- Website notifications and email alerts.
- Two independent AI assistants:
  1. Campus Events Assistant for technical and cultural events.
  2. Placement Assistant for placement drives and placement information.
- Search and filters.
- Contact information for the relevant organiser or placement representative.

### 6.2 Explicitly out of scope — first release

- Registration or application submission on the platform.
- Participant-name collection or forwarding to event organisers.
- Payment collection.
- Attendance tracking.
- Certificate generation or certificate repository.
- WhatsApp integration or WhatsApp notifications.
- Student social networking, chat rooms or public comments.
- Automatic publication of AI-extracted information.
- Public access for non-KLE users.
- Job application tracking or offer acceptance workflow.

Students contact the organiser or follow the organiser's separately communicated process. The platform does not collect registrations.

## 7. Homepage requirements

The homepage shall use a hybrid layout in this order:

1. Important announcements in a slider/carousel.
2. Upcoming campus events across categories.
3. Technical events.
4. Cultural events.
5. Placement opportunities.
6. Access to both AI assistants.

Announcements must have a priority label such as Critical, Important or General. Priority must be assigned by an authorised publisher or administrator, not inferred solely by AI.

## 8. Event information requirements

An event detail page shall show:
- Event title and poster.
- Complete event description.
- Date and time.
- Venue and host KLE college.
- Event type/category.
- Eligibility and participation criteria.
- Organiser name and contact information.
- Frequently asked questions, when supplied.

**Do not include a platform registration deadline field or an external registration link in the agreed event detail-page scope.** If the organiser's poster contains such information, extraction may retain it in the source file for review, but it must not be displayed as a platform registration feature unless the product scope is formally changed.

## 9. Placement information requirements

A placement-drive page should show, when verified and available:
- Company name and company overview.
- Hiring college(s) and applicable branches.
- Drive or announcement date/status.
- Job role/title and role description.
- Work location and employment type, if known.
- Compensation/pay details, if officially disclosed.
- Work culture information, only from an attributable source.
- Eligibility criteria, if provided by the placement cell.
- Pre-placement talk details.
- Screening and assessment stages.
- Interview stages, including technical and HR rounds.
- Outcome categories such as selected, internship offered or other confirmed result.
- Placement-cell contact information.

A placement-outcome record may show company, role, year/batch and KLE college/branch. Student names or identifiable outcomes must only be shown where the college has authorised disclosure and the student privacy/consent requirements have been met. Otherwise show aggregate counts or anonymised records.

## 10. AI requirements

### Campus Events Assistant
- Answer questions using published technical and cultural event records.
- Explain event dates, venues, eligibility and organiser contact details.
- Find events across participating KLE colleges.
- Summarise approved event descriptions and announcements.
- State clearly when information is missing or outdated.

### Placement Assistant
- Answer questions using approved placement-drive and outcome records.
- Explain hiring stages and available role information.
- Find placement information by company, year/batch and college/branch.
- Distinguish confirmed facts from unavailable information.
- Never infer or fabricate salary, eligibility, selection outcomes or company details.

### AI document extraction
- Accept permitted poster and PDF formats.
- Extract candidate fields such as title, organiser, host college, dates, venue, description, eligibility and contact details.
- Show extracted values for representative review.
- Mark uncertain or missing values.
- Preserve the original uploaded file as the source.
- Require an authorised human to correct and approve before publication.

## 11. Publishing and trust requirements

- Only authorised representatives can submit content for their assigned college/category.
- Submissions must have a clear status: Draft, Submitted, Needs Correction, Approved, Published, Rejected, Archived.
- The approval authority and exact approval workflow remain a stakeholder decision.
- Every published record must identify its source, publisher and last-updated time.
- Corrections and status changes must be auditable.
- Expired, cancelled and postponed information must not be presented as active upcoming opportunities.

## 12. Functional requirements

| ID | Requirement |
|---|---|
| FR-01 | The system shall restrict access to authorised KLE users. |
| FR-02 | The system shall support multiple KLE colleges/branches. |
| FR-03 | The system shall display important announcements on the homepage. |
| FR-04 | The system shall display upcoming events across colleges. |
| FR-05 | The system shall provide technical and cultural event sections. |
| FR-06 | The system shall provide placement-drive and placement-outcome information. |
| FR-07 | The system shall provide event and placement detail pages. |
| FR-08 | The system shall allow authorised representatives to submit information manually. |
| FR-09 | The system shall support AI-assisted poster/PDF extraction. |
| FR-10 | The system shall require human verification before publishing AI-extracted content. |
| FR-11 | The system shall provide two separate AI assistants. |
| FR-12 | The system shall support search and filters. |
| FR-13 | The system shall send website notifications and email alerts for configured updates. |
| FR-14 | The system shall identify the source and update time of published information. |
| FR-15 | The system shall enforce role- and college-scoped permissions. |
| FR-16 | The system shall maintain an audit trail for publishing and correction actions. |

## 13. Non-functional requirements

- **Security:** Least-privilege access, secure authentication, server-side permission checks and database-level policies.
- **Privacy:** Collect only necessary student data; protect student identifiers and placement outcomes.
- **Accuracy:** Published information must have an identifiable source and authorised verification.
- **Availability:** Public-facing application services should be monitored; target uptime must be agreed.
- **Performance:** Common event and placement pages should load efficiently on typical mobile connections.
- **Accessibility:** Follow WCAG 2.2 AA as the target accessibility standard.
- **Responsive design:** Support mobile, tablet and desktop.
- **Maintainability:** Separate modules by feature and isolate failures where practical.
- **Auditability:** Record publisher, reviewer, timestamps and material changes.
- **AI safety:** Ground answers in approved records; disclose uncertainty and avoid unsupported claims.

## 14. Assumptions and dependencies

- KLE will identify participating colleges and their official names.
- KLE will nominate authorised club and placement representatives.
- KLE will provide an approved student roster or a secure way to verify student records.
- KLE will define who can approve and publish submissions.
- KLE will approve the use and disclosure of placement outcome information.
- An email delivery provider and AI model/provider will be selected later.
- Event and placement content will be supplied by authorised KLE sources.

## 15. Risks

| Risk | Mitigation |
|---|---|
| Incorrect event information | Human review, source attribution and correction history |
| Outdated announcements | Status and validity review; archive expired records |
| Unauthorised publishing | College/category-scoped roles and database policies |
| Student data exposure | Minimise data, restrict access and obtain approval for disclosure |
| AI extraction errors | Confidence/uncertainty indicators and mandatory human verification |
| AI hallucinations | Retrieval from approved records and abstention when unsupported |
| Low adoption | Simple mobile-first experience and representative onboarding |
| Inconsistent college naming | Maintain an administrator-controlled college directory |

## 16. Acceptance criteria for the first release

- An authorised KLE user can access the platform; an unauthorised external user cannot access restricted information.
- Students can discover events from more than one participating KLE college.
- Technical, cultural and placement information can be found separately.
- Event detail pages follow the agreed field list.
- Placement pages represent the four agreed hiring stages where information is available.
- Representatives can submit manually and by poster/PDF extraction.
- AI-extracted information cannot become public without human approval.
- The two AI assistants answer only from approved information and disclose missing data.
- Website notifications and email alerts work for configured publication events.
- Student-specific placement data is protected according to approved access rules.

## 17. Decisions still requiring stakeholder confirmation

1. Exact list of participating KLE colleges and official branch naming.
2. Whether students authenticate using KLE email, OTP, institutional SSO or another method. Roll number is an identifier, not a password.
3. Exact approval workflow: direct publication, administrator approval or two-level approval.
4. Whether placement outcomes may display student names, or only anonymised/aggregate information.
5. Who may view placement information: all verified KLE users or selected groups.
6. Email alert preferences and whether students can opt out of non-critical emails.
7. Retention period for student roster data, uploaded posters and audit logs.

## 18. Summary

The first release is a KLE-only information portal. It centralises cross-college technical events, cultural events and placement information. Authorised representatives submit information; AI can assist with extraction and answers, but people remain responsible for verification. Students discover information and contact organisers directly. Registration and application management are excluded.
