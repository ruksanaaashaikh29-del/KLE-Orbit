# KLE Campus Platform — Master Documentation Index

| Document field | Value |
|---|---|
| Project | KLE Campus Events and Placement Information Platform |
| Document ID | KLE-INDEX-000 |
| Version | 1.0 — Master navigation and instruction document |
| Intended consumer | Google AI Studio and project contributors |
| Status | Start here |

## 1. Purpose of this index

This is the master instruction document for understanding the KLE Campus Events and Placement Information Platform. Read this document first, then read the referenced documents in the order below.

Do not treat this index as a replacement for the detailed requirements. It tells you which document is authoritative for each subject and how to resolve conflicts.

## 2. Project in one paragraph

The platform is a KLE-only information portal for students, colleges and teachers across participating KLE branches. It centralises technical events, cultural events and placement information that is currently scattered across WhatsApp groups and other channels. Authorised representatives publish verified information. Students discover details and contact organisers or placement representatives directly. The first release does not handle event registration or job applications.

## 3. Required reading order

| Order | File | Purpose |
|---:|---|---|
| 1 | `00_INDEX.md` | Master project context and rules |
| 2 | `01_Product_Requirements_Document.md` | Product purpose, users, scope and features |
| 3 | `02_Technical_Requirements_Specification.md` | Technology responsibilities and quality/security requirements |
| 4 | `03_Database_Design_Document.md` | Logical entities, tables, fields and relationships |
| 5 | `04_File_Structure_Document.md` | Feature modules and isolation principles |
| 6 | `05_Architecture_Diagrams.md` | System context, components and end-to-end architecture |
| 7 | `06_Workflow_Document.md` | User journeys and operational workflows |

## 4. Source-of-truth rules

When answering questions or proposing changes:
1. Use the PRD as the source of truth for product purpose and scope.
2. Use the Technical Requirements Specification for technology and quality constraints.
3. Use the Database Design Document for proposed data entities and relationships.
4. Use the File Structure Document for module boundaries.
5. Use the Architecture Diagrams for system interactions and component relationships.
6. Use the Workflow Document for user and operational journeys.
7. If two documents conflict, report the conflict; do not silently choose one.
8. The latest formally approved change request overrides an older document version.
9. Do not invent missing decisions. Mark them as Open Decision or Assumption.
10. Keep proposed design separate from confirmed decisions.

## 5. Non-negotiable project boundaries

- The platform is only for authorised KLE students, colleges and teachers.
- It supports multiple KLE college branches.
- The first release is an information platform, not a registration/application platform.
- Students contact organisers directly for participation or registration questions.
- Technical and cultural events are separate information categories.
- Placement information is a separate information category.
- Two AI assistants are required:
  - Campus Events Assistant for technical and cultural information.
  - Placement Assistant for placement information.
- Manual information entry and AI-assisted poster/PDF extraction are both required.
- AI extraction must create a draft; a human must verify it before publication.
- The homepage order is: important-announcement slider, upcoming events, technical events, cultural events, placement opportunities, and access to the assistants.
- Website notifications and email alerts are in scope.
- WhatsApp integration is deferred.
- One Supabase project is planned, with `technical`, `cultural` and `placement` schemas. Shared data needs a common schema/location.
- Frontend: HTML5, CSS and JavaScript.
- Backend: Python.
- Database and managed platform services: Supabase.

## 6. Explicit exclusions

Do not add these to the first release unless a formal change is approved:
- Event registration on the platform.
- Participant-name collection or forwarding.
- Job application submission or tracking.
- Payment processing.
- Attendance management.
- Certificate repository.
- WhatsApp integration.
- Public access for non-KLE users.
- Automatic AI publication.
- Student social networking or public chat rooms.

## 7. Placement information model

Placement information should cover the following groups when officially available:

1. **Pre-placement:** role, role description, work culture and pay/compensation.
2. **Screening and assessments:** aptitude, coding and other assessment stages.
3. **Interviews:** technical, HR and other interview rounds.
4. **Offers and outcomes:** selected, internship offered and other verified outcomes.

The platform should support discovery by company and KLE college/branch. Named student placement outcomes are sensitive: do not display a student's name unless KLE has authorised the disclosure and privacy/consent requirements have been satisfied. Aggregate or anonymised results are the safer default.

## 8. Security and privacy instructions

- A roll number is an identifier, not a password or authentication method.
- Student identity must be verified through a KLE-approved authentication process.
- Do not expose the official student roster publicly.
- Do not expose named placement records by default.
- Enforce permissions in the backend and database.
- Use Supabase Row Level Security for exposed data.
- Never place secret/service-role credentials in frontend files.
- Uploaded posters and PDFs are untrusted input.
- AI output is untrusted until checked by an authorised person.
- Use only the minimum student information required.

## 9. Open decisions — do not guess

The following require confirmation from KLE stakeholders:
1. Participating KLE colleges and official campus naming.
2. KLE authentication method.
3. Event/placement publication approval workflow.
4. Whether placement outcomes can display student names or only anonymised/aggregate results.
5. Placement information visibility rules.
6. Student roster import/update process and data retention.
7. Email provider, alert preferences and opt-out policy.
8. AI provider and document extraction limits.
9. Hosting, monitoring, backup and recovery targets.
10. Exact database table types, constraints, indexes and RLS policies.

## 10. How Google AI Studio should use these documents

When asked to analyse, design or build part of the project:
1. Read this index first.
2. Read the relevant detailed document(s).
3. Check the non-negotiable boundaries and exclusions.
4. Reuse the names and responsibilities defined in the documents.
5. Do not introduce an unapproved technology or feature.
6. Do not invent KLE policy, company information, event details or student records.
7. If information is missing, ask a concise clarification or label the assumption.
8. Keep modules independent according to the File Structure Document.
9. Keep AI features grounded in approved platform data.
10. If a requested change affects another document, identify every affected document and recommend updating them together.
11. Do not generate implementation code unless the user explicitly asks for code in a later task.
12. Keep explanations concise and practical.

## 11. Change management

Every approved change should record:
- Change ID.
- Date.
- Requester/approver.
- Reason.
- Affected requirements.
- Affected documents.
- Decision and version.

Do not silently rewrite the agreed product scope.

## 12. External standards and technical references

These references support the documentation approach. They do not override KLE-specific decisions.

- C4 model for architecture communication: https://c4model.com/
- Mermaid flowchart syntax: https://mermaid.js.org/syntax/flowchart.html
- Supabase database overview: https://supabase.com/docs/guides/database/overview
- Supabase Python quickstart: https://supabase.com/docs/guides/getting-started/quickstarts/flask
- Supabase Row Level Security: https://supabase.com/docs/guides/database/postgres/row-level-security
- Supabase security/build guidance: https://supabase.com/docs/guides/getting-started/the-supabase-way-to-build
- OWASP Cheat Sheet Series: https://cheatsheetseries.owasp.org/

## 13. Final project summary

Build a secure, KLE-restricted, multi-college information portal. Centralise technical events, cultural events and placement information. Enable authorised representatives to submit content manually or with AI-assisted extraction, require human verification, and help students discover reliable information through search, email/website notifications and two grounded AI assistants. Keep registration, applications and WhatsApp out of the first release.
