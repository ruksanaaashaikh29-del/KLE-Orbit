# Architecture Diagrams

| Document field | Value |
|---|---|
| Project | KLE Campus Events and Placement Information Platform |
| Document ID | KLE-ARCH-005 |
| Version | 1.0 — Conceptual architecture |
| Notation | C4-inspired views and Mermaid |

## 1. Purpose

Explain the application from user entry through frontend, backend, AI services, database, file storage and notifications. These diagrams describe the proposed design, not a deployed system.

## 2. System context

```mermaid
flowchart LR
    Student[Verified KLE Student]
    Teacher[Teacher / Faculty]
    ClubRep[Club Representative]
    PlacementRep[Placement Representative]
    Admin[Super Administrator]

    Platform[KLE Campus Events and Placement Information Platform]

    Student -->|Discover information and ask questions| Platform
    Teacher -->|View authorised information| Platform
    ClubRep -->|Submit technical/cultural information| Platform
    PlacementRep -->|Submit placement information| Platform
    Admin -->|Manage access, review and governance| Platform

    Platform -->|Approved event and placement information| Student
    Platform -->|Email and website alerts| Student
```

## 3. Container / application architecture

```mermaid
flowchart TB
    U[Verified KLE users]
    FE[Frontend: HTML5, CSS, JavaScript]
    API[Python Backend API]
    AUTH[Supabase Auth / approved KLE identity]
    DB[(Supabase PostgreSQL)]
    STORAGE[(Supabase Storage)]
    EXTRACT[AI Document Extraction Worker]
    EVENTAI[Campus Events Assistant]
    PLACEAI[Placement Assistant]
    SEARCH[Search and Retrieval Service]
    EMAIL[Email Delivery Provider]
    WEBNOTICE[Website Notification Service]
    AI[Selected AI Model Provider]

    U --> FE
    FE --> API
    FE --> AUTH
    API --> AUTH
    API --> DB
    API --> STORAGE
    API --> EXTRACT
    API --> EVENTAI
    API --> PLACEAI
    API --> WEBNOTICE
    API --> EMAIL
    EXTRACT --> STORAGE
    EXTRACT --> AI
    EXTRACT --> DB
    EVENTAI --> SEARCH
    PLACEAI --> SEARCH
    SEARCH --> DB
    EVENTAI --> AI
    PLACEAI --> AI
    WEBNOTICE --> DB
```

## 4. Feature architecture

```mermaid
flowchart TB
    API[Python API Gateway / Application Layer]
    API --> ID[Identity and Permissions]
    API --> COL[College Directory]
    API --> TECH[Technical Events Module]
    API --> CULT[Cultural Events Module]
    API --> PL[Placement Module]
    API --> ANN[Announcements Module]
    API --> SUB[Submission and Review Module]
    API --> FILE[File Management]
    API --> EX[AI Extraction]
    API --> EAI[Campus Events Assistant]
    API --> PAI[Placement Assistant]
    API --> NOT[Notifications]
    API --> AUD[Audit]

    TECH --> DB[(Supabase PostgreSQL)]
    CULT --> DB
    PL --> DB
    COL --> DB
    ID --> DB
    ANN --> DB
    SUB --> DB
    AUD --> DB
    FILE --> ST[(Supabase Storage)]
    EX --> ST
    EX --> DB
    EAI --> DB
    PAI --> DB
    NOT --> DB
    NOT --> MAIL[Email Provider]
```

## 5. Event information lifecycle

```mermaid
flowchart TD
    A[Representative signs in] --> B[Selects authorised college and category]
    B --> C{Information method}
    C -->|Manual| D[Completes event form]
    C -->|Poster/PDF| E[Uploads source document]
    E --> F[Validate and scan file]
    F --> G[AI extracts candidate details]
    G --> H[Representative reviews and corrects]
    D --> I[Validate required information]
    H --> I
    I --> J[Submit for approval]
    J --> K{Review outcome}
    K -->|Correction requested| C
    K -->|Rejected| L[Record rejection reason]
    K -->|Approved| M[Publish event]
    M --> N[Refresh search and AI retrieval]
    M --> O[Website notification and email]
```

## 6. Student information discovery

```mermaid
flowchart TD
    A[Student opens KLE portal] --> B[Authenticate as KLE user]
    B --> C{Identity verified?}
    C -->|No| D[Show access/help message]
    C -->|Yes| E[Load permitted college/profile context]
    E --> F[Homepage]
    F --> G[Important announcements]
    F --> H[Upcoming events]
    F --> I[Technical events]
    F --> J[Cultural events]
    F --> K[Placement opportunities]
    G --> L[Open detail page]
    H --> L
    I --> L
    J --> L
    K --> M[Open placement details]
    L --> N[Read details and contact organiser]
    M --> O[Read drive stages and approved outcome information]
```

## 7. AI assistant retrieval architecture

```mermaid
flowchart LR
    Q[Student question] --> AUTH[Verify user and permissions]
    AUTH --> ROUTE{Assistant selected}
    ROUTE -->|Campus Events| ER[Retrieve approved technical/cultural records]
    ROUTE -->|Placement| PR[Retrieve approved placement records]
    ER --> CTX[Build permission-filtered context]
    PR --> CTX
    CTX --> MODEL[AI model generates grounded answer]
    MODEL --> CHECK[Check sources and uncertainty]
    CHECK --> ANS[Answer with record references]
    CHECK -->|Insufficient evidence| ABSTAIN[Explain information is unavailable]
```

## 8. Deployment view

```mermaid
flowchart TB
    Browser[User browser]
    Hosting[Frontend hosting]
    BackendHost[Python backend hosting]
    WorkerHost[Background worker runtime]
    Supabase[Supabase project]
    Mail[Email provider]
    AIProvider[AI provider]
    Monitoring[Logs and monitoring]

    Browser --> Hosting
    Hosting --> BackendHost
    BackendHost --> Supabase
    BackendHost --> WorkerHost
    WorkerHost --> Supabase
    BackendHost --> Mail
    WorkerHost --> AIProvider
    BackendHost --> AIProvider
    BackendHost --> Monitoring
    WorkerHost --> Monitoring
```

## 9. Architecture principles

- One Supabase project with the agreed technical, cultural and placement schemas; shared tables require a common location.
- The browser is not a trusted security boundary.
- Python backend enforces business rules and protected operations.
- Supabase RLS enforces data permissions at database level.
- AI services retrieve approved records only.
- AI-generated extraction output remains a draft until reviewed.
- Email, AI and extraction failures must not prevent core browsing.
- Use audit records for sensitive publishing and access-management changes.
- Use the C4 model to keep context, container and component views at appropriate levels of detail.

## 10. Summary

The user interacts with the web frontend. The Python backend validates identity and permissions, coordinates feature modules, and accesses Supabase. AI assistants retrieve approved data. Poster/PDF extraction produces drafts for human review. Notifications are sent only after configured publication events.
