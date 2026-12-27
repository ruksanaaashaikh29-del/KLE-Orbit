# Database Design Document

| Document field | Value |
|---|---|
| Project | KLE Campus Events and Placement Information Platform |
| Document ID | KLE-DB-003 |
| Version | 1.0 — Logical design proposal |
| Database | Supabase PostgreSQL |
| Status | Conceptual/logical model; not final SQL schema |

## 1. Purpose

Describe the proposed data entities, tables, columns, relationships and ownership. This document is a logical design for discussion. Exact column types, constraints, indexes, policies and migrations must be finalised during detailed design.

## 2. Database organisation

The agreed direction is:
- One Supabase project.
- Three logical schemas: `technical`, `cultural` and `placement`.
- Shared identity, college directory, announcements, notification and audit capabilities must be designed carefully.

**Important design note:** PostgreSQL schemas are namespaces inside one database; they are not independent databases. Shared entities such as users and colleges should not be duplicated in every category. The final decision on which shared tables live in a common schema (for example, `public` or a dedicated shared schema) must be confirmed during detailed design.

## 3. Entity relationship overview

```mermaid
erDiagram
    COLLEGES ||--o{ USER_PROFILES : has
    AUTH_USERS ||--o| USER_PROFILES : maps_to
    USER_PROFILES ||--o{ USER_ROLES : assigned
    ROLES ||--o{ USER_ROLES : defines
    COLLEGES ||--o{ EVENTS : hosts
    USER_PROFILES ||--o{ EVENTS : submits
    EVENTS ||--o{ EVENT_DOCUMENTS : has
    EVENTS ||--o{ EVENT_FAQS : has
    COLLEGES ||--o{ PLACEMENT_DRIVES : hosts
    COMPANIES ||--o{ PLACEMENT_DRIVES : conducts
    PLACEMENT_DRIVES ||--o{ PLACEMENT_STAGES : includes
    COMPANIES ||--o{ PLACEMENT_OUTCOMES : records
    COLLEGES ||--o{ PLACEMENT_OUTCOMES : reports
    STUDENTS ||--o{ PLACEMENT_OUTCOMES : may_have
    USER_PROFILES ||--o{ SUBMISSIONS : creates
    SUBMISSIONS ||--o{ REVIEW_ACTIONS : reviewed_by
    USER_PROFILES ||--o{ NOTIFICATIONS : receives
    USER_PROFILES ||--o{ AUDIT_LOGS : performs
```

## 4. Shared tables

The following are proposed shared entities. They may reside in a shared schema rather than in the three category schemas.

### 4.1 `colleges`

| Column | Meaning |
|---|---|
| college_id (PK) | Unique college identifier |
| official_name | Official KLE college name |
| short_name | Approved short name |
| branch_code | Official branch/campus code, if available |
| address | College address |
| city | City/town |
| state | State |
| is_active | Whether the college participates |
| created_at | Creation timestamp |
| updated_at | Last update timestamp |

### 4.2 `user_profiles`

| Column | Meaning |
|---|---|
| user_id (PK/FK) | Maps to authenticated identity |
| college_id (FK) | User's primary college |
| display_name | Approved display name |
| email | Verified institutional or approved email |
| account_status | Active, suspended or pending |
| created_at | Creation timestamp |
| updated_at | Last update timestamp |

Do not store a password in this table. Authentication credentials belong to the identity provider.

### 4.3 `roles`

| Column | Meaning |
|---|---|
| role_id (PK) | Unique role |
| role_name | Student, Teacher, Club Representative, Placement Representative, Super Admin |
| description | Role purpose |

### 4.4 `user_roles`

| Column | Meaning |
|---|---|
| user_role_id (PK) | Assignment identifier |
| user_id (FK) | User receiving role |
| role_id (FK) | Assigned role |
| college_id (FK, nullable) | College scope |
| category_scope | Technical, Cultural, Placement or platform-wide |
| assigned_by (FK) | Administrator who assigned role |
| valid_from | Start date |
| valid_until | Optional expiry |
| status | Active or revoked |

A user may have more than one scoped role.

### 4.5 `student_roster`

| Column | Meaning |
|---|---|
| student_id (PK) | Internal student identifier |
| college_id (FK) | KLE college |
| registration_number | Official unique student number |
| full_name | Official name |
| branch | Academic branch |
| academic_year | Current academic year |
| batch_year | Graduation/batch year |
| roster_status | Active, graduated, inactive or corrected |
| source_reference | Import/source reference |
| last_verified_at | Last roster verification |

Treat registration numbers as sensitive identifiers. Do not expose roster lookup endpoints publicly. Define access, retention and correction rules with KLE.

## 5. Technical event schema

Proposed schema: `technical`

### 5.1 `technical.events`

| Column | Meaning |
|---|---|
| event_id (PK) | Unique event |
| host_college_id (FK) | College conducting event |
| submitted_by (FK) | Authorised representative |
| title | Event title |
| description | Full description |
| event_type | Hackathon, workshop, coding contest, seminar, etc. |
| poster_file_id (FK) | Uploaded poster/document reference |
| start_at | Start date/time |
| end_at | End date/time, if known |
| venue | Physical or online venue |
| eligibility_text | Participation criteria |
| organiser_name | Contact person/team |
| organiser_contact | Approved contact information |
| status | Draft, review, published, upcoming, ongoing, completed, cancelled, postponed, archived |
| priority | Critical, Important, General |
| source_type | Manual or AI-assisted |
| published_at | Publication timestamp |
| last_updated_at | Last update |

### 5.2 `technical.event_documents`

| Column | Meaning |
|---|---|
| document_id (PK) | Document identifier |
| event_id (FK) | Related event |
| storage_object_key | Private storage object reference |
| file_name | Original filename |
| mime_type | Verified file type |
| file_size | File size |
| uploaded_by (FK) | Uploader |
| uploaded_at | Upload time |
| visibility | Private, approved/public-to-KLE |

### 5.3 `technical.event_faqs`

| Column | Meaning |
|---|---|
| faq_id (PK) | FAQ identifier |
| event_id (FK) | Related event |
| question | Question |
| answer | Approved answer |
| display_order | Display sequence |
| is_published | Visibility |

## 6. Cultural event schema

Proposed schema: `cultural`

Use the same logical event fields as the technical event schema, with a cultural event type taxonomy such as festival, performance, art, music, dance, literary event or competition.

### 6.1 `cultural.events`

| Column | Meaning |
|---|---|
| event_id (PK) | Unique cultural event |
| host_college_id (FK) | Host college |
| submitted_by (FK) | Representative |
| title | Event title |
| description | Full description |
| event_type | Cultural event subtype |
| poster_file_id (FK) | Poster reference |
| start_at | Start date/time |
| end_at | End date/time, if known |
| venue | Venue |
| eligibility_text | Who can participate |
| organiser_name | Organiser |
| organiser_contact | Approved contact |
| status | Publication/event lifecycle status |
| priority | Critical, Important, General |
| source_type | Manual or AI-assisted |
| published_at | Publication time |
| last_updated_at | Last update |

### 6.2 `cultural.event_documents` and `cultural.event_faqs`

Use the same purpose and field definitions as the technical equivalents. Shared implementation may be considered, but the agreed category separation must remain clear to users and administrators.

## 7. Placement schema

Proposed schema: `placement`

### 7.1 `placement.companies`

| Column | Meaning |
|---|---|
| company_id (PK) | Company identifier |
| company_name | Official company name |
| company_description | Verified overview |
| official_website | Official website, if verified |
| industry | Industry classification |
| created_at | Creation time |
| updated_at | Last update |

### 7.2 `placement.drives`

| Column | Meaning |
|---|---|
| drive_id (PK) | Placement drive identifier |
| company_id (FK) | Hiring company |
| host_college_id (FK) | College/placement cell publishing the drive |
| submitted_by (FK) | Placement representative |
| drive_title | Drive title |
| role_title | Offered role |
| role_description | Role description |
| work_location | Job location, if known |
| employment_type | Full-time, internship or other |
| compensation_details | Officially disclosed pay details |
| work_culture_details | Attributable, verified information |
| eligibility_details | Criteria supplied by placement cell |
| announcement_date | Announcement date |
| drive_status | Upcoming, ongoing, completed, cancelled, archived |
| source_reference | Source document/reference |
| published_at | Publication time |
| last_updated_at | Last update |

### 7.3 `placement.drive_stages`

| Column | Meaning |
|---|---|
| stage_id (PK) | Stage identifier |
| drive_id (FK) | Related drive |
| stage_order | Sequence |
| stage_type | Pre-placement, screening, assessment, interview, offer or other |
| stage_name | Specific stage name |
| description | Verified stage details |
| assessment_type | Aptitude, coding, technical interview, HR, etc. |
| is_confirmed | Whether confirmed by placement cell |

The four key information groups are:
1. Pre-placement: role, work culture and pay (when available).
2. Screening/assessments: aptitude, coding and other assessments.
3. Interviews: technical, HR and other rounds.
4. Offers: selected, internship and other verified outcomes.

### 7.4 `placement.students`

This is an internal placement-domain reference to the official student roster. Prefer a foreign key to the shared student record rather than duplicating personal details.

| Column | Meaning |
|---|---|
| student_id (PK/FK) | Shared student identifier |
| placement_visibility_status | Whether placement profile may be displayed |
| verified_at | Last verification |

### 7.5 `placement.outcomes`

| Column | Meaning |
|---|---|
| outcome_id (PK) | Outcome identifier |
| drive_id (FK, nullable) | Related drive, if known |
| company_id (FK) | Company |
| student_id (FK, nullable) | Student reference; restricted |
| college_id (FK) | KLE college/branch |
| role_title | Role |
| outcome_type | Selected, internship offered, offer confirmed, etc. |
| batch_year | Student batch |
| verification_status | Pending, verified, rejected |
| disclosure_status | Private, anonymised, approved for named display |
| verified_by (FK) | Placement authority |
| verified_at | Verification time |

Student names must not be publicly visible by default. Use aggregate or anonymised outcomes unless KLE authorises identifiable disclosure and applicable student privacy requirements are satisfied.

## 8. Workflow and platform support tables

### 8.1 `submissions`

| Column | Meaning |
|---|---|
| submission_id (PK) | Submission identifier |
| content_type | Technical event, cultural event or placement |
| record_id | Related record identifier |
| submitted_by (FK) | Representative |
| submission_status | Draft, submitted, needs correction, approved, rejected, published |
| submitted_at | Submission time |
| reviewed_at | Review time |
| reviewer_id (FK) | Reviewer |
| review_note | Review comment |

Because `record_id` may refer to different schemas, enforce referential integrity through a deliberate design (separate typed foreign keys, category-specific submission tables or a controlled service). Do not rely on an unchecked polymorphic identifier.

### 8.2 `uploaded_files`

| Column | Meaning |
|---|---|
| file_id (PK) | File identifier |
| uploaded_by (FK) | Uploader |
| storage_object_key | Private storage location |
| original_filename | Original name |
| detected_mime_type | Verified file type |
| file_size | File size |
| scan_status | Pending, clean, rejected or failed |
| file_status | Uploaded, processing, approved, rejected |
| uploaded_at | Timestamp |

### 8.3 `ai_extraction_jobs`

| Column | Meaning |
|---|---|
| extraction_id (PK) | Job identifier |
| file_id (FK) | Source file |
| requested_by (FK) | Representative |
| extracted_content_type | Technical, cultural or placement |
| extracted_fields | Structured candidate fields |
| confidence/uncertainty | Field-level confidence or review flag |
| job_status | Queued, processing, completed, failed |
| reviewed_by (FK) | Human reviewer |
| reviewed_at | Review time |
| error_summary | Safe error description |

### 8.4 `announcements`

| Column | Meaning |
|---|---|
| announcement_id (PK) | Announcement |
| title | Announcement title |
| body | Announcement text |
| priority | Critical, Important, General |
| target_college_id (FK, nullable) | Target college; null may mean all authorised KLE users |
| category | Technical, Cultural, Placement or General |
| status | Draft, published, archived |
| created_by (FK) | Publisher |
| published_at | Publication time |
| expires_at | Optional expiry |

### 8.5 `notifications`

| Column | Meaning |
|---|---|
| notification_id (PK) | Notification |
| user_id (FK) | Recipient |
| notification_type | Website or email |
| title | Notification title |
| message | Notification content |
| related_record_type | Event, placement drive or announcement |
| related_record_id | Related record |
| delivery_status | Pending, sent, failed, read |
| created_at | Creation time |
| sent_at | Delivery time |
| read_at | Read time |

### 8.6 `audit_logs`

| Column | Meaning |
|---|---|
| audit_id (PK) | Audit record |
| actor_user_id (FK) | User performing action |
| action | Create, edit, approve, publish, reject, archive, role change |
| entity_type | Record type |
| entity_id | Record identifier |
| old_value_summary | Safe change summary |
| new_value_summary | Safe change summary |
| created_at | Action time |

Do not store passwords, tokens, private keys or unnecessary sensitive data in audit logs.

## 9. Key relationships

- One college can host many events.
- One college can publish many placement drives.
- One company can conduct many drives.
- One placement drive can contain multiple hiring stages.
- One student may have multiple verified placement outcomes over time, subject to policy.
- One representative may submit many records within assigned scopes.
- One uploaded file may produce an extraction job.
- One record may have multiple review/audit actions.
- One user may receive multiple notifications.

## 10. Data lifecycle

```mermaid
flowchart TD
    A[Representative submits information] --> B[Create draft record]
    B --> C{Manual or uploaded file?}
    C -->|Manual| D[Validate entered fields]
    C -->|Poster or PDF| E[Scan and extract fields]
    E --> F[Human checks extracted information]
    D --> G[Submit for review]
    F --> G
    G --> H{Authorised review decision}
    H -->|Needs correction| B
    H -->|Rejected| I[Keep rejected record and reason]
    H -->|Approved| J[Publish approved information]
    J --> K[Update search and AI knowledge]
    J --> L[Send configured notifications]
    K --> M[Review, correct, archive or update later]
```

## 11. Data security rules

- Apply RLS to exposed tables and explicitly test each role.
- Keep student roster and named placement outcomes restricted.
- Scope representative write permissions by college and category.
- Students may only see placement details approved for their access group.
- Use private storage for source documents unless approved for KLE-wide display.
- Do not expose internal identifiers as authorisation controls.
- Keep service credentials on the backend.
- Maintain audit history for sensitive changes.

## 12. Indexing and performance considerations

Final indexes must be selected after query patterns are confirmed. Likely candidates:
- College identifiers on event and placement tables.
- Event status and start date.
- Placement company, drive status and batch year.
- Submission status and submitted timestamp.
- Notification recipient and read status.
- Student registration number, with restricted access.

Avoid indexing every column without evidence; validate query plans with realistic data.

## 13. Open database decisions

1. Confirm the shared schema name and exact location of common tables.
2. Confirm whether technical and cultural tables will be structurally duplicated or use a shared event core with category-specific views.
3. Confirm student roster import format and update frequency.
4. Confirm named placement outcome disclosure policy.
5. Confirm retention periods.
6. Confirm whether event FAQs are manually maintained or AI-suggested and reviewed.

## 14. Summary

The logical model separates technical, cultural and placement information while reusing shared colleges, users, roles, files, announcements, notifications and audit concepts. Placement outcomes require special privacy controls. This is a design proposal, not a final migration-ready schema.
