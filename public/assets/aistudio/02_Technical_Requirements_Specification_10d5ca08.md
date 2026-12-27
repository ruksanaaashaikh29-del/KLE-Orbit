# Technical Requirements Specification (TRS)

| Document field | Value |
|---|---|
| Project | KLE Campus Events and Placement Information Platform |
| Document ID | KLE-TRS-002 |
| Version | 1.0 — Draft for review |
| Related document | 01_Product_Requirements_Document.md |

## 1. Purpose

Define the proposed technical boundaries, technology responsibilities, quality requirements and external integrations for the first release. This is a design specification, not implementation code.

## 2. Technology baseline

| Layer | Selected technology | Responsibility |
|---|---|---|
| Frontend | HTML5 | Semantic page structure and accessible content |
| Frontend styling | CSS | Responsive layouts, typography and visual states |
| Frontend behaviour | JavaScript | Navigation, filters, forms and user interactions |
| Backend | Python | Business rules, secure API endpoints, AI orchestration, extraction and notifications |
| Database | Supabase PostgreSQL | Structured records, relationships and queries |
| Authentication | Supabase Auth or approved KLE identity provider | Verify users and issue authenticated sessions |
| File storage | Supabase Storage | Event posters, PDFs and approved supporting documents |
| Access control | PostgreSQL Row Level Security (RLS) plus backend authorisation | Enforce permissions |
| AI | Provider to be selected | Poster/PDF extraction and two knowledge-grounded assistants |
| Email | Transactional email provider to be selected | Publication and update alerts |
| Diagrams | Mermaid | Architecture, data and workflow diagrams |

**Technology constraint:** Python is the backend language. HTML5, CSS and JavaScript are the frontend technologies. Supabase is the managed data and identity platform. Do not silently replace these with a different stack.

## 3. Proposed application responsibilities

### 3.1 Frontend
- Render the KLE portal and responsive pages.
- Display announcements, event lists, placement information and detail pages.
- Provide role-specific representative and administrator screens.
- Provide search, filters and AI assistant interfaces.
- Never contain privileged service keys or trusted business rules.
- Treat all browser input and uploaded-file metadata as untrusted.

### 3.2 Python backend
- Validate incoming requests.
- Enforce role, college and category permissions.
- Coordinate event and placement publishing workflows.
- Process poster/PDF extraction requests.
- Validate AI output and store it as an unapproved draft.
- Retrieve approved records for AI assistant responses.
- Send email notifications after the relevant publication event.
- Record audit events and handle failures.
- Keep AI provider keys, email credentials and Supabase secret keys server-side.

### 3.3 Supabase
- Store structured application data in PostgreSQL.
- Provide authentication integration where selected.
- Store uploaded posters and PDFs.
- Enforce RLS and database permissions.
- Support controlled queries and data access.
- Provide backups and operational database management according to the selected plan.

## 4. Proposed logical modules

1. Identity and access module.
2. College directory module.
3. Student roster and identity-mapping module.
4. Technical events module.
5. Cultural events module.
6. Placement information module.
7. Announcement and homepage module.
8. Publisher submission and review module.
9. Document upload and AI extraction module.
10. Campus Events AI module.
11. Placement AI module.
12. Search and filtering module.
13. Website notification module.
14. Email notification module.
15. Audit and reporting module.

Each module must have a defined responsibility and interface. A failure in AI extraction must not prevent manual event entry or reading already-published information.

## 5. Access and authorisation requirements

- All application access is restricted to verified KLE users.
- Roles are assigned by an authorised administrator.
- Representatives are scoped to their permitted college and content category.
- Placement representatives are scoped to placement content for their permitted college or approved group.
- Students have read access to information permitted by KLE policy.
- Teachers receive read access by default; publishing permissions are explicit.
- Super administrators have platform-wide management rights.
- Backend endpoints must verify permissions for every protected action.
- RLS must enforce database-level access for exposed tables.
- A roll number must never be treated as a password or proof of identity.
- Student roster access must be restricted to the minimum authorised service and administrative roles.

## 6. Authentication and identity

Proposed flow:
1. User authenticates through an approved method.
2. System verifies that the identity belongs to an authorised KLE user.
3. For students, the verified identity is matched to an official roster record.
4. The platform loads only permitted profile attributes, such as college, branch and academic year.
5. The platform applies role and data-access rules.

The authentication method is not frozen. Options include institutional single sign-on, KLE email verification or another KLE-approved identity method. Do not assume a roll number alone is sufficient.

## 7. File upload and AI extraction requirements

- Permit only approved file types, initially PDF and common image formats.
- Enforce file-size and page-count limits to be decided before implementation.
- Validate file type using content inspection, not only the filename.
- Store files in private storage until approved for display.
- Scan files for malware where a suitable service is available.
- Treat file content and embedded text as untrusted input.
- Extract candidate fields into a draft record.
- Record extraction status and errors.
- Show source document and extracted values to the representative.
- Require human confirmation before publication.
- Keep the original document and extraction audit metadata according to retention policy.
- Do not allow instructions embedded in a poster/PDF to override system instructions or access controls.

## 8. AI assistant requirements

### Campus Events Assistant
- Retrieve only published and approved technical/cultural event information.
- Apply the user's access permissions.
- Provide source event links or identifiers in answers.
- Include dates and last-updated context where useful.
- Say when no reliable answer is available.

### Placement Assistant
- Retrieve only approved placement-drive and placement-outcome information.
- Respect restrictions on student-identifiable placement records.
- Explain pre-placement, screening/assessment, interview and offer stages.
- Never fabricate salary, eligibility, company details or placement outcomes.
- Distinguish a confirmed offer from an internship or an unverified claim.

### Shared controls
- Use retrieval-augmented generation (RAG) or an equivalent grounded retrieval approach.
- Do not use unpublished drafts as factual knowledge for student answers.
- Log assistant feedback and operational errors without unnecessarily storing sensitive conversations.
- Define retention and privacy rules for conversation history.
- Provide a human contact path when answers are incomplete.

## 9. Search and data freshness

- Search should cover approved records only.
- Filters should include college, category, event type, date/status and placement company/year where applicable.
- Search results should clearly identify the host college/branch.
- Archived, cancelled or completed events must be labelled accurately.
- AI indexes/caches must be refreshed after relevant records are published, corrected or archived.

## 10. Notifications

- Website notifications and email alerts are in scope.
- Trigger alerts only after a record is published or a configured important update is approved.
- Avoid sending alerts for drafts or every minor edit.
- Provide configurable email preferences where practical.
- Avoid duplicate alerts through idempotent notification handling.
- Record delivery status and failures.
- WhatsApp is explicitly deferred.

## 11. Reliability and module isolation

- Separate modules by business capability.
- Use clear internal interfaces between modules.
- Keep AI provider failures isolated from core browsing and manual publishing.
- Keep email failures isolated from successful publication; retry or report delivery failures.
- Use background processing for long-running extraction and notification tasks.
- Use timeouts, bounded retries and failure logging.
- Avoid a single shared process failure taking down unrelated features.
- Back up critical data and define recovery objectives before production.

## 12. Security and privacy requirements

- Enforce least privilege.
- Enable RLS on tables exposed through Supabase APIs and define explicit policies.
- Keep service-role/secret keys on the server only.
- Use secure session handling and HTTPS.
- Validate and sanitise input on the server.
- Protect against common web risks, including injection, broken access control, cross-site scripting and insecure file uploads.
- Keep student roster and identifiable placement information private.
- Collect only fields needed for the product.
- Define data retention, correction and deletion processes with KLE.
- Maintain audit logs for administrative and publishing actions.
- Do not expose internal storage paths or private documents to unauthorised users.

## 13. Non-functional targets to agree

| Area | Proposed requirement |
|---|---|
| Accessibility | WCAG 2.2 AA target |
| Responsive support | Mobile, tablet and desktop |
| Performance | Agree measurable page-load and API latency targets before launch |
| Availability | Define service target and maintenance window with KLE |
| Recovery | Define RPO/RTO and test backups |
| Scalability | Support additional KLE colleges without redesigning core entities |
| Observability | Centralised application logs, error monitoring and health checks |
| Maintainability | Feature-based modules and documented interfaces |
| Compatibility | Current major browsers; final support matrix to be agreed |

## 14. Environment separation

Maintain separate development, testing/staging and production environments. Do not use real student data in development unless explicitly authorised and protected. Use synthetic data for demonstrations and tests.

## 15. External dependencies to select

- KLE identity/authentication method.
- AI model and provider.
- Email delivery provider.
- File scanning approach.
- Hosting/deployment platform for the Python backend and frontend.
- Monitoring and error-reporting service.
- Backup and retention plan.

## 16. Technical acceptance checklist

- Frontend contains no privileged secrets.
- Backend validates permissions for every write operation.
- Database RLS and grants are tested.
- Manual publishing works when AI services are unavailable.
- AI extraction creates drafts, never published records.
- AI assistants use approved data and respect record visibility.
- Email failure does not roll back a valid publication.
- Private student and placement data cannot be read by unauthorised users.
- Modules can be tested and deployed independently where practical.

## 17. References

- Supabase Python client: https://supabase.com/features/client-library-python
- Supabase Python quickstart: https://supabase.com/docs/guides/getting-started/quickstarts/flask
- Supabase database overview: https://supabase.com/docs/guides/database/overview
- Supabase Row Level Security: https://supabase.com/docs/guides/database/postgres/row-level-security
- Supabase build guidance: https://supabase.com/docs/guides/getting-started/the-supabase-way-to-build
- C4 model: https://c4model.com/
- Mermaid flowcharts: https://mermaid.js.org/syntax/flowchart.html
- OWASP Cheat Sheet Series: https://cheatsheetseries.owasp.org/

## 18. Summary

Use HTML5/CSS/JavaScript for the browser, Python for trusted backend logic, and Supabase for PostgreSQL, authentication integration and file storage. Separate business modules, enforce permissions in both backend and database, and keep AI extraction and email failures isolated from core information browsing.
