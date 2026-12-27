# Application File Structure Document

| Document field | Value |
|---|---|
| Project | KLE Campus Events and Placement Information Platform |
| Document ID | KLE-FS-004 |
| Version | 1.0 — Proposed structure |
| Purpose | Feature isolation and maintainability |

## 1. Design objective

Organise the application by business feature so that a fault in one feature is less likely to affect unrelated features.

**Important:** Separate folders improve maintainability but do not automatically provide crash isolation. Runtime isolation also requires independent processes/jobs, timeouts, error handling, health checks and deployment boundaries.

## 2. Proposed high-level structure

```text
kle-campus-platform/
|
|-- frontend/
|   |-- pages/
|   |   |-- home/
|   |   |-- technical-events/
|   |   |-- cultural-events/
|   |   |-- placements/
|   |   |-- event-details/
|   |   |-- placement-details/
|   |   |-- announcements/
|   |   |-- assistants/
|   |   |-- authentication/
|   |   |-- representative-dashboard/
|   |   |-- admin-dashboard/
|   |
|   |-- assets/
|   |   |-- images/
|   |   |-- icons/
|   |   |-- fonts/
|   |
|   |-- styles/
|   |-- scripts/
|   |-- shared-components/
|   |-- accessibility/
|
|-- backend/
|   |-- application/
|   |   |-- identity/
|   |   |-- colleges/
|   |   |-- student-roster/
|   |   |-- technical-events/
|   |   |-- cultural-events/
|   |   |-- placements/
|   |   |-- announcements/
|   |   |-- submissions-review/
|   |   |-- file-management/
|   |   |-- ai-extraction/
|   |   |-- campus-events-assistant/
|   |   |-- placement-assistant/
|   |   |-- search/
|   |   |-- notifications/
|   |   |-- email/
|   |   |-- audit/
|   |
|   |-- shared/
|   |   |-- configuration/
|   |   |-- authentication/
|   |   |-- authorisation/
|   |   |-- database/
|   |   |-- validation/
|   |   |-- logging/
|   |   |-- error-handling/
|   |
|   |-- api/
|   |-- background-workers/
|   |-- integrations/
|   |   |-- supabase/
|   |   |-- ai-provider/
|   |   |-- email-provider/
|   |   |-- file-scanning/
|
|-- database/
|   |-- migrations/
|   |-- policies/
|   |-- seed-data/
|   |-- schema-documents/
|   |-- tests/
|
|-- tests/
|   |-- unit/
|   |-- integration/
|   |-- security/
|   |-- end-to-end/
|
|-- operations/
|   |-- deployment/
|   |-- monitoring/
|   |-- backup-recovery/
|   |-- runbooks/
|
|-- documentation/
|   |-- 00_INDEX.md
|   |-- 01_Product_Requirements_Document.md
|   |-- 02_Technical_Requirements_Specification.md
|   |-- 03_Database_Design_Document.md
|   |-- 04_File_Structure_Document.md
|   |-- 05_Architecture_Diagrams.md
|   |-- 06_Workflow_Document.md
|
|-- project-management/
|   |-- decisions/
|   |-- risks/
|   |-- change-requests/
|
|-- README.md
```

## 3. Module responsibility

| Module | Responsibility | Must not own |
|---|---|---|
| identity | Authentication and identity mapping | Event business rules |
| colleges | Official KLE college directory | User credentials |
| student-roster | Restricted student academic attributes | Public event content |
| technical-events | Technical event rules and queries | Placement outcomes |
| cultural-events | Cultural event rules and queries | Placement outcomes |
| placements | Company, drive, stage and outcome information | Event registration |
| announcements | Homepage announcement lifecycle | AI model execution |
| submissions-review | Submission and approval state | File parsing |
| file-management | Upload, storage and file validation | Publishing decisions |
| ai-extraction | Poster/PDF extraction into drafts | Final approval |
| campus-events-assistant | Answers from approved event records | Placement-only answers |
| placement-assistant | Answers from approved placement records | Event publishing |
| notifications | In-app notification records | Email provider credentials |
| email | Email delivery and retry | Deciding whether content is approved |
| audit | Append-only audit records | Editing business records |

## 4. Isolation rules

1. Each feature exposes a defined service/API boundary.
2. A module must not directly modify another module's internal data.
3. Shared utilities must remain small and generic.
4. AI extraction and assistants run as separate background-capable services.
5. Email sending runs independently from the request that publishes content.
6. Failures must be logged with a correlation/reference ID.
7. Long-running work must use bounded retries and timeouts.
8. Core read-only pages must remain available if an AI provider is down.
9. Manual entry must remain available if poster/PDF extraction is down.
10. Database migrations must be reviewed and tested before production.

## 5. Suggested runtime boundaries

| Runtime unit | Features | Failure impact to limit |
|---|---|---|
| Web frontend | Student and representative pages | Browser UI only |
| Core Python API | Identity, event/placement reads and writes | Core application |
| Extraction worker | Poster/PDF processing | Upload extraction only |
| AI assistant service | Two grounded assistants | AI responses only |
| Notification worker | Website/email delivery | Alerts only |
| Supabase | Database, Auth and Storage | Shared managed dependency |

These are logical boundaries. The deployment choice may combine or separate units depending on scale and budget.

## 6. Naming and ownership rules

- Use consistent lowercase, hyphenated feature folder names.
- Keep technical, cultural and placement business logic separate.
- Keep shared identity and college data in shared modules.
- Keep secrets outside source control.
- Keep tests close to the feature where appropriate and also maintain cross-feature integration tests.
- Document each module's owner, inputs, outputs and dependencies.

## 7. Summary

Use a feature-oriented structure with explicit service boundaries. Separate AI extraction, AI assistants and notification workers from core browsing and publishing. Folder separation alone is not crash isolation; runtime boundaries, retries, monitoring and tests are also required.
