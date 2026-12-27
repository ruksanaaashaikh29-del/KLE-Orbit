# User Journey and Workflow Document

| Document field | Value |
|---|---|
| Project | KLE Campus Events and Placement Information Platform |
| Document ID | KLE-WF-006 |
| Version | 1.0 — Proposed user journeys |

## 1. Purpose

Describe how each user interacts with the platform from entry to completion of their task.

## 2. User groups

- Student.
- Teacher/faculty.
- College club representative.
- Placement cell representative.
- Super administrator.

## 3. Student journey — discover an event

1. Student opens the KLE portal.
2. Student authenticates through the approved KLE identity method.
3. Platform verifies KLE access and loads permitted profile context.
4. Student sees important announcements.
5. Student browses upcoming events across colleges.
6. Student filters by technical or cultural category, college or date.
7. Student opens an event detail page.
8. Student reads title, poster, description, date/time, venue, eligibility and organiser contact.
9. Student contacts the organiser directly for questions or participation instructions.

```mermaid
flowchart TD
    A[Open portal] --> B[Authenticate]
    B --> C{KLE identity verified?}
    C -->|No| D[Access denied or support path]
    C -->|Yes| E[View homepage]
    E --> F[Browse announcements and upcoming events]
    F --> G[Filter by category or college]
    G --> H[Open event details]
    H --> I[Read information]
    I --> J[Contact organiser directly]
```

**Boundary:** The platform does not collect the student's event registration or forward participant names.

## 4. Student journey — discover placement information

1. Student signs in.
2. Student opens Placement Opportunities.
3. Student searches or filters by company, college, batch/year or drive status.
4. Student opens a company or placement-drive page.
5. Student reviews role, available pay/work-culture details and eligibility information.
6. Student reviews pre-placement, assessment, interview and offer stages.
7. Student views verified placement outcomes permitted by KLE policy.
8. Student contacts the placement cell for clarification.

```mermaid
flowchart TD
    A[Open placements] --> B[Search/filter]
    B --> C[Open company or drive]
    C --> D[Review role and eligibility]
    D --> E[Review pre-placement details]
    E --> F[Review screening and assessments]
    F --> G[Review interview stages]
    G --> H[Review verified offer/outcome information]
    H --> I[Contact placement cell if needed]
```

## 5. Club representative journey — manual event submission

1. Representative signs in.
2. Backend verifies role, assigned college and permitted category.
3. Representative chooses Technical or Cultural.
4. Representative enters event details.
5. System validates required fields and contact details.
6. Representative saves a draft or submits for review.
7. Reviewer takes the configured action.
8. Representative corrects the record if requested.
9. Approved information is published.
10. Search and AI retrieval are refreshed.
11. Configured website notifications and email alerts are sent.

```mermaid
flowchart TD
    A[Representative signs in] --> B[Verify role and college scope]
    B --> C{Authorised?}
    C -->|No| D[Block submission]
    C -->|Yes| E[Choose Technical or Cultural]
    E --> F[Enter event details]
    F --> G[Validate fields]
    G --> H[Submit for review]
    H --> I{Review decision}
    I -->|Needs correction| F
    I -->|Rejected| J[Show reason]
    I -->|Approved| K[Publish]
    K --> L[Refresh search and AI knowledge]
    K --> M[Send configured alerts]
```

## 6. Representative journey — AI-assisted poster/PDF submission

1. Representative signs in and chooses an authorised category.
2. Representative uploads a poster or PDF.
3. Platform validates file type, size and safety.
4. Extraction worker reads the document.
5. AI suggests candidate title, date, venue, description, eligibility and contact fields.
6. System marks uncertain or missing fields.
7. Representative compares the suggestions with the original document.
8. Representative edits and confirms the fields.
9. Submission enters the review process.
10. Only approved information is published.

```mermaid
flowchart TD
    A[Upload poster or PDF] --> B[Validate and scan file]
    B --> C{File accepted?}
    C -->|No| D[Reject upload and explain]
    C -->|Yes| E[AI extracts candidate fields]
    E --> F[Show source beside extracted fields]
    F --> G[Representative reviews and edits]
    G --> H{Information accurate?}
    H -->|No| G
    H -->|Yes| I[Submit for review]
    I --> J[Human approval]
    J --> K[Publish approved information]
```

## 7. Placement representative journey

1. Placement representative signs in.
2. System verifies placement role and college scope.
3. Representative creates or updates company information.
4. Representative enters a placement drive and role details.
5. Representative adds known pre-placement details.
6. Representative adds screening and assessment stages.
7. Representative adds interview stages.
8. Representative adds verified offer/outcome information.
9. Placement authority reviews and approves the information.
10. Approved information becomes available to authorised KLE users.
11. Placement Assistant retrieval and configured notifications are refreshed.

```mermaid
flowchart TD
    A[Placement representative signs in] --> B[Verify placement permission]
    B --> C[Create or select company]
    C --> D[Enter role and drive details]
    D --> E[Add pre-placement information]
    E --> F[Add screening and assessment stages]
    F --> G[Add interview stages]
    G --> H[Add verified outcomes]
    H --> I[Submit for review]
    I --> J{Approved?}
    J -->|No| K[Correct or retain as rejected]
    J -->|Yes| L[Publish placement information]
    L --> M[Refresh Placement Assistant]
    L --> N[Send configured alerts]
```

## 8. Teacher/faculty journey

- Teacher authenticates as a verified KLE user.
- Teacher views authorised campus events and placement information.
- If assigned an additional representative role, teacher can submit information only within that role's college/category scope.
- Teacher can report incorrect information through the defined correction channel.

## 9. Administrator journey

- Verify and manage participating college records.
- Assign, update and revoke representative roles.
- Review submitted information according to the approved workflow.
- Approve, reject or request corrections.
- Manage announcements and priority.
- Review audit history and reported inaccuracies.
- Manage student roster imports under restricted access.
- Monitor notification, extraction and AI service failures.

## 10. Notification journey

1. A record is approved and published.
2. Platform determines the configured target audience.
3. Website notification is created.
4. Email alert is queued for eligible recipients.
5. Delivery result is recorded.
6. Failed email attempts are retried within configured limits or reported.
7. User can open the related published information.

No WhatsApp delivery is included in the first release.

## 11. AI question journey

1. Student opens either Campus Events Assistant or Placement Assistant.
2. Student asks a question.
3. System verifies user access.
4. Selected assistant retrieves approved, permission-filtered records.
5. AI creates an answer using retrieved information.
6. Answer includes relevant record references where supported.
7. If no reliable information exists, assistant says so and suggests contacting the relevant representative.

## 12. Exception and failure paths

| Situation | Expected behaviour |
|---|---|
| User is not verified as KLE | Block restricted access and show support guidance |
| Representative has wrong college/category scope | Deny submission |
| Uploaded file is unsafe or unsupported | Reject upload with a clear reason |
| AI extraction fails | Allow manual entry or retry |
| AI extracts incorrect details | Representative corrects before review |
| Reviewer rejects submission | Keep rejection reason and do not publish |
| Email provider fails | Keep publication; retry/log email failure |
| AI assistant unavailable | Keep event and placement browsing available |
| Record becomes outdated | Mark corrected, completed, cancelled or archived as appropriate |
| Student asks for unavailable information | State that verified information is unavailable |

## 13. Summary

Students discover and understand information, then contact the relevant organiser or placement cell themselves. Representatives submit content manually or through AI-assisted extraction. Human review controls publication. Administrators manage identity, permissions, quality and platform governance.
