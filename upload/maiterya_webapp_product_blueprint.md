# Maiterya — Web Application Product Blueprint

**Product:** Maiterya NGO Web Platform  
**Geographic scope:** India (national)  
**Primary focus:** Climate change and environmental action + child rights  
**Initial delivery:** Responsive web application only  
**Document type:** Product scope, MVP requirements and technical direction

---

## 1. Product vision

Maiterya will be a national community-impact platform that connects people with the organisation's work in climate action and child rights. The web application should help visitors learn about these causes, discover initiatives, participate in activities, volunteer, contribute financially where legally permitted, and understand the results of Maiterya's work.

The platform should be more than a static NGO website. It should support the actual operating cycle of an NGO:

1. Publish programmes, campaigns and learning resources.
2. Invite people, schools and institutions to participate.
3. Manage volunteers, registrations, events and field activities.
4. Review and verify programme results.
5. Publish transparent, evidence-backed impact information.

### Product principles

- **One organisation, two mission areas:** Climate Action and Child Rights should be distinct programme areas using shared platform services.
- **Public by default, private where necessary:** Public information should be accessible without registration. Personal, financial and safeguarding data must remain protected.
- **Impact must be verifiable:** Public figures should be based on reviewed records, not unverified submissions.
- **National-ready:** Support Indian states, districts, localities and multiple languages from the beginning.
- **Accessible and responsive:** The web app must work on desktop, tablet and mobile browsers. A responsive web experience is not a substitute for a native mobile application.
- **Privacy and safeguarding by design:** Avoid collecting children's personal information unless a clearly defined and lawful programme need requires it.

---

## 2. Product scope and application structure

For the first release, build **one web application** with two connected experiences:

### 2.1 Public-facing experience

Accessible without login. It provides:

- Maiterya's mission, vision, organisation profile and contact information.
- Climate Action and Child Rights information.
- Projects, campaigns, events and news.
- Learning resources and downloadable materials.
- Volunteer and institutional-partnership enquiries.
- Donation information and, only after eligibility checks, online donation processing.
- Public impact dashboard and published reports.
- Child-help and emergency contact information.

### 2.2 Authenticated workspace

A secure area for approved users. Features are shown according to the user's role and geographic responsibility.

- Volunteer profile and applications.
- Event and campaign registrations.
- Assigned tasks and field activity submissions.
- Project and campaign management.
- Volunteer and institution management.
- Content publishing.
- Donation and finance administration.
- Impact verification and reporting.
- Restricted safeguarding administration for specifically authorised personnel.
- User, role, permission and audit management.

### 2.3 Suggested route structure

```text
/                           Public home
/about                      About Maiterya
/our-work                   Overview of mission areas
/climate                    Climate Action landing page
/climate/projects           Climate projects
/climate/report             Environmental concern reporting
/child-rights               Child Rights landing page
/child-rights/resources     Educational resources
/child-rights/get-help      Verified help and emergency contacts
/programmes                 Programmes
/projects                   Public projects
/projects/:slug             Project details
/campaigns                  Campaign listing
/campaigns/:slug            Campaign details
/events                     Events listing
/events/:slug               Event details
/knowledge                  Knowledge and learning centre
/impact                     Public impact dashboard
/volunteer                  Volunteer information and application
/partners                   School, institution and CSR enquiries
/donate                     Donation information / donation flow
/contact                    Contact Maiterya
/privacy                    Privacy notice
/terms                      Terms of use

/login                      Login
/register                   Account registration, where required
/app                        Authenticated workspace home
/app/profile                User profile
/app/my-applications        Volunteer applications
/app/my-registrations       Event and campaign registrations
/app/my-tasks               Assigned tasks
/app/field-reports          Field reports
/app/admin                  Administration dashboard
/app/admin/users            User and role management
/app/admin/projects         Project management
/app/admin/campaigns        Campaign management
/app/admin/events           Event management
/app/admin/volunteers       Volunteer management
/app/admin/institutions     Institution management
/app/admin/content          Content management
/app/admin/donations        Donation management
/app/admin/finance          Finance and reconciliation
/app/admin/impact           Impact indicators and verification
/app/admin/reports          Reports
/app/admin/safeguarding     Restricted safeguarding workspace
/app/admin/settings         Platform configuration
```

Routes are illustrative. The final route map should be aligned with the chosen framework and information architecture.

---

## 3. Audiences and user roles

The platform should use one identity system. A user may hold more than one role; for example, a person may be both a volunteer and a donor.

| User type / role | Main capabilities |
|---|---|
| Public visitor | Browse public information, resources, projects, events and impact reports |
| Registered supporter | Manage profile, save interests, register for activities and view participation history |
| Volunteer | Apply for opportunities, access approved assignments, submit permitted activity reports and view certificates |
| Parent / guardian | Access parent resources and programme information; complete relevant consent workflows where required |
| Teacher / school coordinator | Submit institutional enquiries and coordinate approved school activities |
| Institution / partner | Maintain organisation contact details and participate in approved partnerships |
| Field worker | View assigned work, submit field reports and evidence, and record activity outcomes |
| District coordinator | Manage assigned district programmes, activities and volunteers |
| State coordinator | Oversee assigned state-level activities and district coordination |
| Programme manager | Manage projects, campaigns, resources, targets and programme outcomes |
| Finance manager | Review donations, transactions, receipts, refunds, expenses and reconciliations |
| Content editor | Create and update articles, resources, campaigns and public pages within assigned permissions |
| Safeguarding officer | Access narrowly scoped, confidential safeguarding workflows |
| Administrator | Manage day-to-day platform operations and approved user permissions |
| Super administrator | Configure the platform and manage high-level access controls |

### Role and access rules

- Enforce permissions on the server for every protected action and record.
- Apply geographic scope to relevant roles: national, state, district or project-specific.
- Do not rely on hiding buttons or pages in the browser as an authorization mechanism.
- Separate finance permissions from general programme-management permissions.
- Separate safeguarding data from ordinary user, volunteer, project and analytics records.
- Log sensitive administrative actions, including permission changes and access to restricted records.
- Review administrator accounts and privileged access periodically.

### Children and young participants

For the MVP, children should be able to access public educational material without creating an account. Avoid child profiles, public child directories, open messaging and direct adult-to-child communication. Where a programme genuinely requires a child's personal information, design a specific parent/guardian- or institution-mediated workflow and obtain appropriate legal and safeguarding review before collecting it.

---

## 4. Functional modules

### 4.1 Home and public information

**Purpose:** Explain Maiterya's mission and guide visitors to useful actions.

**Requirements:**
- Mission, vision and organisation overview.
- Featured Climate Action and Child Rights initiatives.
- Featured projects and active campaigns.
- Upcoming events.
- Volunteer and partnership calls to action.
- Latest articles and announcements.
- Approved impact highlights.
- Contact details and social links.
- Clear links to privacy, terms and help information.

### 4.2 Climate Action

**Purpose:** Publish environmental programmes and record community action.

**MVP capabilities:**
- Climate change and environmental awareness resources.
- Project listings and project detail pages.
- Plantation project records, including species, location, planting date and verified counts.
- Follow-up survival inspections for plantation projects.
- Water conservation, waste management, biodiversity and community resilience project categories.
- Environmental concern submission form.
- Project activity and progress updates.
- Related events and volunteer opportunities.

**Environmental concern reporting fields:**
- Category (for example, waste, plastic pollution, water pollution, tree cutting or other).
- Description.
- State, district and locality.
- Optional map location, subject to user permission.
- Optional photograph or supporting file.
- Date observed.
- Optional contact details.
- Consent and privacy acknowledgement.

**Report workflow:**

`Submitted → Under review → More information required / Assigned → Action recorded → Closed`

Do not describe a report as verified or resolved until an authorised reviewer has checked the evidence. Do not expose submitter contact information or sensitive location details publicly.

### 4.3 Child Rights and Development

**Purpose:** Provide accessible, age-appropriate information and point people to trusted support.

**MVP capabilities:**
- Know Your Rights learning centre.
- Right to education, protection, equality, health, nutrition and participation resources.
- Child safety and prevention awareness.
- Parent and guardian resources.
- Teacher and educator resources.
- Education and scholarship information.
- Verified government schemes and support directory.
- Child-help and emergency contacts.
- Downloadable guides and educational material.

**Safety boundary:** The public app should not be positioned as an emergency service or a replacement for statutory reporting channels. For urgent situations, clearly direct users to the relevant official services. Any internal safeguarding workflow must be limited to trained, authorised personnel and operate under a written safeguarding policy and referral procedure.

### 4.4 Projects and programmes

A **programme** is a sustained area of work. A **project** is a defined implementation effort under a programme. A **campaign** is a public-facing initiative that can promote or support one or more projects. An **event** is a time-bound activity.

**Project fields:**
- Project title and unique identifier.
- Programme and mission area.
- Description and objectives.
- State, district and locality.
- Project owner and responsible team.
- Start date, planned end date and status.
- Target groups and participation requirements.
- Objectives, milestones and measurable indicators.
- Related campaigns and events.
- Approved photographs and documents.
- Progress updates and verification records.
- Budget and fund information, where authorised.

**Project statuses:** Draft, review, approved, published, active, paused, completed, archived.

### 4.5 Campaigns and events

**Campaign capabilities:**
- Create, review, publish, schedule and close campaigns.
- Assign a mission area and related project(s).
- Define dates, geographic scope, target audience and objectives.
- Add registration requirements and volunteer opportunities.
- Publish progress updates and final results.
- Optionally associate an eligible fundraising purpose.

**Event capabilities:**
- Event details, schedule, venue or online link.
- Capacity and registration window.
- Eligibility and participation instructions.
- Registration review where required.
- Attendance recording by authorised staff.
- Cancellation and update notifications.
- Post-event report and participation summary.

### 4.6 Volunteer management

**Public application form:**
- Name and contact details.
- State, district and city.
- Areas of interest.
- Skills and experience.
- Availability and preferred participation mode.
- Relevant declarations and consent.

**Administrative capabilities:**
- Review and approve applications.
- Request further information.
- Maintain verification status.
- Record training and safeguarding induction.
- Assign volunteers to appropriate events and projects.
- Record attendance and verified participation.
- Issue participation certificates.
- Maintain volunteer history.

Collect only information necessary for the role. Do not make Aadhaar collection a routine registration requirement. Apply additional checks and restrictions before assigning anyone to child-facing activities.

### 4.7 Schools and institutional partnerships

**MVP capabilities:**
- School, college, NGO and corporate enquiry form.
- Institution profile and contact person.
- Partnership interest and proposed area of collaboration.
- State and district details.
- Enquiry assignment and follow-up status.
- Link institutions to approved programmes, campaigns and events.

A full school management or CSR reporting suite is outside the initial MVP.

### 4.8 Field operations and reporting

**MVP capabilities:**
- Assigned projects and activities.
- Structured field-report forms.
- Activity date and geographic location.
- Attendance totals and activity details.
- Photo and document evidence.
- Draft, submitted, returned and approved states.
- Reviewer comments and approval history.
- Offline support is not required for the initial web-only release; forms should nevertheless tolerate interrupted sessions and avoid losing entered data where practical.

**Example workflow:** A field worker submits an environmental education activity report. A supervisor reviews the school or community, date, attendance totals, description and evidence. Once approved, the permitted aggregate metrics become available to programme reporting.

### 4.9 Donations and finance

**Conditional MVP capabilities:**
- Donation information and eligible domestic donation flow.
- One-time contribution.
- Project-specific contribution only where funds can lawfully be earmarked and tracked.
- Payment order and gateway integration.
- Verified payment status and webhook processing.
- Donation history and receipt generation.
- Refund records.
- Donation reconciliation.
- Basic expense and project-utilisation records for authorised finance users.

**Important:** Activate online donations only after Maiterya's legal eligibility, payment gateway account, bank details, receipt wording and applicable registrations have been reviewed. Do not claim tax deductibility unless the organisation has the required valid approval. Do not accept foreign contributions unless the applicable FCRA registration or prior permission is in place.

If these checks are not complete at launch, publish donation information and a contact/enquiry route instead of accepting payments.

### 4.10 Impact and transparency

**Public dashboard:**
- Approved climate indicators.
- Approved child-rights programme indicators.
- Active and completed projects.
- Events and communities reached.
- Volunteer participation.
- Geographic coverage.
- Published annual and project reports.
- Financial summaries where appropriate and approved.

**Administrative capabilities:**
- Define indicators and their units.
- Record observations and reporting periods.
- Attach evidence and source references.
- Review and approve submissions.
- Maintain correction history.
- Publish approved aggregate figures.

Every public metric should have a definition, unit, reporting period, source and verification status. Distinguish outputs (for example, saplings planted) from outcomes (for example, survival rate after a defined period). Avoid double-counting people across events.

### 4.11 Knowledge centre and content management

**Public content types:** Articles, guides, FAQs, videos, downloadable resources, scheme information, campaign pages, event pages and annual reports.

**CMS capabilities:**
- Draft, review, approval, scheduling and publishing.
- Categories and tags.
- Featured content.
- Media library.
- SEO metadata.
- English and Hindi content initially.
- Translation status and reviewer attribution.
- Archive and revision history.

Legal and child-safety information should be reviewed by an appropriate subject-matter expert before publication. Machine translation alone is not sufficient for high-stakes guidance.

### 4.12 Notifications and communication

**MVP capabilities:**
- Email notifications for account, application and event updates.
- In-app notification centre for authenticated users.
- Administrative announcements.
- Notification preferences and unsubscribe handling where applicable.

SMS and WhatsApp integration can be added after provider, consent, template and regulatory requirements are assessed. Do not send sensitive child-related details in notifications.

### 4.13 Safeguarding administration

For the initial release, include policy and operational controls rather than a broad case-management product:
- Safeguarding policy and code-of-conduct documents.
- Staff and volunteer training records.
- Authorisation status for child-facing assignments.
- Designated safeguarding officer and escalation contact details.
- Restricted internal referral records only if Maiterya has trained personnel and an approved procedure.
- Strict access controls and audit logs.

Do not create an unrestricted public abuse-reporting inbox. Do not store identifiable child case details in ordinary project, volunteer or analytics tables.

---

## 5. MVP scope and priorities

### P0 — Required for the first usable release

| Area | Scope |
|---|---|
| Public website | Home, About, Contact, mission pages, privacy and terms |
| Climate Action | Resources, public projects and environmental initiative reporting form |
| Child Rights | Rights resources, parent/teacher resources and verified help directory |
| Knowledge centre | Articles, categories, search and downloadable resources |
| Projects | Create, review, publish, update and archive |
| Campaigns | Create, publish, register and close |
| Events | List, detail, registration and attendance administration |
| Volunteers | Application, review, approval and basic profile |
| Admin | Dashboard, user roles, content, projects, campaigns and events |
| Impact | Basic public summary using approved metrics only |
| Security | Server-side permissions, audit logging, secure sessions and validation |
| Responsive UX | Desktop, tablet and mobile browser support |

### P1 — Add after core workflows are stable

- Field-report evidence and supervisor approval.
- Volunteer assignment and training records.
- School and institution enquiry management.
- Email notification automation.
- English and Hindi content workflow.
- Donation processing, once eligibility and payment setup are confirmed.
- Plantation survival tracking.
- Project-level expenditure and utilisation summaries.
- Downloadable certificates.
- Advanced filters and district-level reporting.

### P2 — Future expansion

- More Indian languages.
- Advanced geographic maps and analytics.
- School eco-club workspace.
- CSR partner reporting portal.
- Offline-capable field application or native mobile app.
- AI-assisted knowledge search using approved Maiterya content.
- Advanced programme outcome measurement.
- Integrations with official climate and environmental data sources.

### Explicitly out of scope for the first release

- Native Android or iOS apps.
- Separate apps for volunteers, students, donors or administrators.
- Open social network or public user-to-user messaging.
- Adult-to-child direct messaging.
- Public child profiles or child directories.
- Public child case-management or unrestricted abuse-report submission.
- Live volunteer tracking.
- Predictive climate analytics.
- Microservices architecture.
- Complex automated CSR compliance workflows.

---

## 6. Recommended web technology stack

Build a responsive web application using a TypeScript-based stack.

| Layer | Recommended technology | Purpose |
|---|---|---|
| Web framework | Next.js (React) | Public website and authenticated workspace |
| Language | TypeScript | Type safety across the application |
| UI | Tailwind CSS + accessible component library | Consistent responsive interface |
| Backend | NestJS modular monolith, or well-separated server-side modules in the Next.js application | Business logic and API |
| API style | Versioned REST API + OpenAPI | Stable contracts and documentation |
| Database | PostgreSQL | Relational application data |
| ORM | Drizzle ORM or Prisma | Schema and database access |
| Geographic support | PostGIS, when geographic queries justify it | Location and boundary queries |
| File storage | Cloudflare R2 or S3-compatible private storage | Images and documents |
| Authentication | Secure server-managed sessions or short-lived token strategy | User identity and access |
| Validation | Zod or equivalent schema validation | Input validation and shared contracts |
| Email | Resend or equivalent transactional provider | Account and operational email |
| Payments | Suitable Indian payment gateway | Domestic donations, after eligibility checks |
| Monitoring | Sentry or equivalent | Error and performance monitoring |
| Analytics | Privacy-conscious, consent-aware analytics | Product usage measurement |
| Deployment | Managed hosting suitable for Next.js and the API | Build, deploy and operate the web app |

### Architecture choice

For the MVP, use a **modular monolith**. Keep business areas separated into modules, but avoid independent microservices until scale or operational needs justify them.

Two implementation options are reasonable:

1. **Single Next.js application with server-side modules:** Suitable for a relatively small MVP if the team wants one deployment and the backend needs are modest.
2. **Next.js frontend + NestJS API:** Better when the backend is expected to become substantial, when API contracts need to serve future clients, or when the development team prefers a clearly separated frontend and backend.

For Maiterya's planned operational scope, the recommended long-term starting point is **Next.js + NestJS + PostgreSQL**, while still deploying only the web application initially.

---

## 7. Suggested repository structure

```text
maiterya/
├── apps/
│   ├── web/                    # Next.js public site + authenticated workspace
│   └── api/                    # NestJS API
│
├── packages/
│   ├── types/                  # Shared TypeScript types
│   ├── validations/            # Shared Zod schemas
│   ├── api-client/             # Generated or typed API client
│   ├── constants/              # Shared constants
│   └── config/                 # Shared lint and TypeScript config
│
├── database/
│   ├── schema/                 # Database schema definitions
│   ├── migrations/             # Version-controlled migrations
│   └── seed/                   # Reference data and development seed data
│
├── docs/
│   ├── product/                # PRD and workflows
│   ├── architecture/           # Architecture decisions
│   ├── api/                    # API contracts
│   ├── security/               # Security and privacy design
│   └── operations/              # Deployment and runbooks
│
└── infrastructure/
    ├── deployment/
    └── monitoring/
```

If a separate API is not justified at the start, keep the code structured so that business logic can later be extracted without rewriting the product.

---

## 8. High-level system architecture

```mermaid
flowchart TB
    subgraph USERS[Web Users]
        A[Public visitors]
        B[Volunteers and supporters]
        C[Field workers and coordinators]
        D[Administrators and finance team]
    end

    subgraph WEB[One Responsive Web Application]
        E[Public pages]
        F[Authenticated workspace]
        G[Admin dashboard]
    end

    subgraph API[Backend - Modular Monolith]
        H[Authentication and access control]
        I[Climate and environmental projects]
        J[Child-rights resources]
        K[Projects campaigns and events]
        L[Volunteers and institutions]
        M[Field operations]
        N[Donations and finance]
        O[Impact and reporting]
        P[CMS and notifications]
        Q[Restricted safeguarding module]
    end

    subgraph DATA[Data Services]
        R[(PostgreSQL)]
        S[(Private object storage)]
        T[Background jobs]
        U[Audit and monitoring]
    end

    subgraph EXT[External Services]
        V[Payment gateway]
        W[Email / SMS provider]
        X[Approved public data sources]
    end

    A --> E
    B --> F
    C --> F
    D --> G
    E --> H
    F --> H
    G --> H
    H --> I
    H --> J
    H --> K
    H --> L
    H --> M
    H --> N
    H --> O
    H --> P
    H --> Q
    I --> R
    J --> R
    K --> R
    L --> R
    M --> R
    N --> R
    O --> R
    Q --> R
    API --> S
    API --> T
    API --> U
    N <--> V
    P --> W
    I <--> X
```

All interfaces must use the same source of truth. A project edited by an authorised administrator should appear consistently on the public website and in the relevant authenticated workspace after publication.

---

## 9. Database domains and core entities

| Domain | Example entities |
|---|---|
| Identity | users, profiles, roles, permissions, user_roles, sessions |
| Geography | countries, states, districts, sub_districts, localities |
| Organization | departments, staff_profiles, regional_assignments |
| Programmes | programmes, projects, project_members, milestones |
| Campaigns | campaigns, campaign_projects, campaign_registrations |
| Events | events, event_registrations, attendance |
| Volunteers | volunteer_profiles, applications, verifications, training_records, assignments |
| Institutions | institutions, institution_contacts, partnership_enquiries |
| Climate | plantation_records, survival_checks, environmental_reports |
| Child-rights content | topics, resources, schemes, help_directory_entries |
| Field operations | field_reports, survey_templates, survey_submissions, attachments, approvals |
| Donations | donations, payment_orders, transactions, receipts, refunds |
| Finance | expenses, grants, allocations, reconciliation_records |
| Impact | indicators, metric_observations, evidence, verification_records |
| Content | articles, pages, categories, translations, media_assets |
| Communication | notifications, templates, preferences |
| Security | audit_logs, consent_records, access_reviews |

### Data modelling rules

- Use internal UUIDs for primary keys; do not expose sequential database IDs in public routes.
- Keep public slugs separate from internal identifiers.
- Use a configurable national geographic hierarchy; do not hardcode one state or district.
- Separate programmes, projects, campaigns and events because they represent different concepts.
- Record who submitted, reviewed and approved important operational data.
- Keep payment orders, gateway transactions, donations, receipts and refunds separately traceable.
- Keep sensitive safeguarding records in a separately controlled schema or datastore with stricter credentials and access policies.
- Use soft deletion only where appropriate; define retention and deletion policies for personal and sensitive records.
- Store dates and timestamps consistently, and display them in the relevant Indian time zone where appropriate.

---

## 10. API design

Use versioned REST endpoints and publish an OpenAPI specification. Example endpoint groups:

```text
/api/v1/auth/*
/api/v1/users/*
/api/v1/geography/*
/api/v1/programmes/*
/api/v1/projects/*
/api/v1/climate/*
/api/v1/child-rights/*
/api/v1/campaigns/*
/api/v1/events/*
/api/v1/volunteers/*
/api/v1/institutions/*
/api/v1/field-reports/*
/api/v1/donations/*
/api/v1/finance/*
/api/v1/impact/*
/api/v1/content/*
/api/v1/notifications/*
/api/v1/admin/*
```

Example operations:

```http
GET    /api/v1/projects
GET    /api/v1/projects/:id
POST   /api/v1/projects
PATCH  /api/v1/projects/:id

GET    /api/v1/campaigns
POST   /api/v1/campaigns
POST   /api/v1/events/:id/register

POST   /api/v1/volunteers/applications
GET    /api/v1/volunteers/me

POST   /api/v1/climate/environmental-reports
POST   /api/v1/field-reports
POST   /api/v1/field-reports/:id/submit
POST   /api/v1/field-reports/:id/approve

GET    /api/v1/impact/public-summary
GET    /api/v1/impact/projects/:projectId
```

Endpoint names are examples and should be finalised in the API contract.

### API requirements

- Server-side authorization on every protected operation.
- Object-level and geographic-scope checks to prevent unauthorised record access.
- Schema validation for all inputs.
- Rate limiting and abuse controls for public forms and authentication.
- Pagination, filtering and predictable sorting.
- Consistent error formats.
- Secure file-upload validation and private storage by default.
- Idempotency for payment and other retry-prone operations.
- Payment webhook signature verification and replay protection.
- Audit events for high-risk administrative actions.
- No sensitive child or safeguarding information in logs, analytics events or error messages.

---

## 11. Security, privacy and compliance

Maiterya's platform serves children, volunteers, donors and the general public. Privacy and safeguarding requirements must influence product design from the first release.

### 11.1 Child data and safeguarding

- Let children access public learning material without signing in.
- Avoid child profiles and unnecessary collection of children's personal data.
- Where processing children's personal data is genuinely needed, implement the appropriate verifiable parent/guardian consent and notice requirements after legal review.
- Do not expose identifiable child locations, contact details or case information.
- Do not create unrestricted adult-to-child messaging.
- Obtain appropriate permission and review before publishing identifiable photographs or stories of children.
- Separate safeguarding records from ordinary CRM and programme data.
- Restrict access to trained, designated personnel and log access.
- Define escalation, referral, retention and deletion procedures.

India's Digital Personal Data Protection Act, 2023 and the Digital Personal Data Protection Rules, 2025 should be included in the compliance review. The commencement timetable is phased; confirm the provisions in force and the implementation dates applicable at the time of launch rather than assuming all provisions commence simultaneously.

For suspected offences covered by POCSO, the application must not replace statutory reporting. The organisation's procedures should direct relevant concerns to the appropriate official reporting channels, including the Special Juvenile Police Unit or local police, as required by law.

### 11.2 Platform security

- HTTPS throughout.
- Secure, HTTP-only session cookies where cookie-based sessions are used.
- CSRF protection where applicable.
- Content Security Policy and appropriate security headers.
- Password hashing using a modern password-hashing algorithm if passwords are supported.
- Rate limits and abuse prevention on public endpoints.
- MFA for administrators and privileged users.
- Least-privilege role and geographic permissions.
- Private object storage and short-lived signed download URLs.
- File type, size and malware checks for uploads.
- Database backups and tested restoration procedures.
- Secrets stored outside source control.
- Dependency, code and infrastructure security checks.
- Centralised audit logging and security monitoring.
- Regular access reviews and incident response procedures.

### 11.3 NGO and donation compliance checks

Before enabling payments, Maiterya should verify its actual registrations, eligibility and operational processes with qualified legal and finance advisers.

Check as applicable:

- NGO Darpan registration and details.
- 12A and 80G registration/approval status, where relevant.
- CSR-1 and eligibility requirements if acting as a CSR implementing agency.
- FCRA registration or prior permission before accepting foreign contributions.
- Appropriate accounting, donor receipts, reconciliation and reporting.
- Payment gateway onboarding and bank account documentation.
- Privacy notice, terms, refund policy and donation-purpose wording.

Do not claim that a donation is tax-deductible unless the necessary valid approval applies. Keep foreign contributions disabled unless the applicable FCRA conditions are satisfied.

---

## 12. Non-functional requirements

| Area | Requirement |
|---|---|
| Responsive design | Usable on desktop, tablet and mobile browsers |
| Accessibility | Aim for WCAG 2.2 AA; keyboard navigation, focus states, labels and contrast |
| Performance | Optimise images, caching, pagination and server-rendered public pages |
| SEO | Public pages should have meaningful metadata, canonical URLs and sitemap support |
| Reliability | Backups, monitoring, error handling and recovery procedures |
| Privacy | Data minimisation, purpose limitation and retention controls |
| Security | Threat modelling, testing and least-privilege access |
| Localization | English and Hindi initially; architecture supports more languages |
| Auditability | Record important changes and approvals |
| Maintainability | Documented modules, migrations, API contracts and tests |
| Scalability | Support growth in projects, users, regions and content without premature microservices |

---

## 13. Key user journeys and acceptance criteria

### Journey A — Public visitor explores Maiterya

1. Visitor opens the website without logging in.
2. Visitor understands Maiterya's two mission areas.
3. Visitor browses projects, campaigns, events and learning resources.
4. Visitor sees verified impact information and official help contacts.

**Acceptance:** Public pages load without an account, are responsive, and do not expose private records.

### Journey B — Volunteer applies

1. Visitor opens the volunteer page.
2. Visitor reads role requirements and safeguarding expectations.
3. Visitor submits the application and verifies contact details.
4. Application appears in the authorised administration workspace.
5. Reviewer approves, declines or requests more information.
6. Approved volunteer sees relevant next steps and opportunities.

**Acceptance:** Applicant can see their application status; only authorised reviewers can access application details; approval does not automatically authorise child-facing work.

### Journey C — Administrator publishes a project

1. Programme manager creates a project.
2. Manager selects mission area, programme, geography, dates and indicators.
3. Project is saved as draft and sent for review where required.
4. Authorised reviewer approves publication.
5. Project appears on the public website.
6. Updates and evidence are recorded over time.

**Acceptance:** Draft and unapproved projects are not public; publication and edits are audit logged.

### Journey D — Field worker submits evidence

1. Field worker opens an assigned activity.
2. Worker submits activity details, date, location and permitted evidence.
3. Supervisor reviews the submission.
4. Supervisor approves or returns it with comments.
5. Approved metrics become available to reporting.

**Acceptance:** Unapproved reports do not affect public impact statistics.

### Journey E — Donation

1. Supporter selects an eligible donation purpose.
2. Backend creates a payment order.
3. Payment provider processes the transaction.
4. Backend verifies the signed webhook and payment status.
5. Donation record is reconciled and receipt is generated.

**Acceptance:** A browser redirect alone never marks a payment as successful; webhook processing is verified and idempotent. This workflow is enabled only after legal and payment eligibility checks.

### Journey F — Public impact dashboard

1. Administrator defines an indicator and reporting period.
2. Field or programme team submits observations and evidence.
3. Authorised reviewer verifies the record.
4. Approved aggregate is published.
5. Public dashboard displays the metric with unit and reporting period.

**Acceptance:** Every public metric is traceable to reviewed records and does not reveal personal or safeguarding information.

---

## 14. Development roadmap

### Release 1 — Foundation

- Confirm brand, content and product requirements.
- Set up repository, environments and deployment pipeline.
- Implement database and migrations.
- Implement authentication, roles and permissions.
- Implement geography reference data.
- Build responsive public website shell.
- Build authenticated administration shell.
- Implement CMS foundations.

### Release 2 — Core NGO programmes

- Climate Action content and projects.
- Child Rights educational content and help directory.
- Programmes, projects and campaigns.
- Events and registrations.
- Volunteer applications and management.
- Public project pages.

### Release 3 — Operations and impact

- Field reports and attachments.
- Review and approval workflows.
- Attendance and volunteer assignments.
- Impact indicators and verification.
- Public impact dashboard.
- Email notifications.

### Release 4 — Finance and launch readiness

- Donation gateway, only if eligible and approved.
- Receipts, refunds and reconciliation.
- Basic finance administration.
- Security and accessibility testing.
- Privacy and safeguarding review.
- Backup and restore testing.
- Production monitoring and incident runbooks.

### Release 5 — National expansion

- Additional Indian languages.
- State and district coordinator workflows.
- School and institution workspace enhancements.
- Advanced geographic reports.
- More detailed programme outcome measurement.
- Evaluate demand for a future native mobile app.

---

## 15. Launch checklist

### Product and content
- [ ] Maiterya's mission, vision and organisational information approved.
- [ ] Climate Action and Child Rights content reviewed.
- [ ] Public contact details and official help contacts verified.
- [ ] Project and campaign publishing workflow tested.
- [ ] Privacy notice, terms and relevant policies published.

### Administration
- [ ] Roles and permissions defined and tested.
- [ ] Geographic access restrictions tested.
- [ ] Volunteer review process operational.
- [ ] Project and field-report approval processes tested.
- [ ] Audit logs available to authorised administrators.

### Security and privacy
- [ ] Admin MFA enabled.
- [ ] Access to sensitive records tested.
- [ ] Child information minimised and protected.
- [ ] File uploads validated and stored privately.
- [ ] Rate limiting and abuse protection enabled.
- [ ] Backup restoration tested.
- [ ] Security assessment completed.
- [ ] Data retention and deletion processes documented.

### Finance (only if donations are enabled)
- [ ] NGO eligibility and payment gateway onboarding verified.
- [ ] Donation wording and purpose approved.
- [ ] Receipt and refund workflows tested.
- [ ] Webhook signature and duplicate-event handling tested.
- [ ] Reconciliation process documented.
- [ ] Foreign contributions disabled unless separately authorised.

### Web quality
- [ ] Tested on current desktop and mobile browsers.
- [ ] Keyboard navigation and accessibility checked.
- [ ] Public pages have SEO metadata and sitemap.
- [ ] Forms have clear validation and error messages.
- [ ] Analytics exclude sensitive personal and child-related data.
- [ ] Production monitoring and support ownership assigned.

---

## 16. Product decisions to freeze before implementation

| Decision | Recommendation |
|---|---|
| Initial product | One responsive web application |
| Native apps | Out of scope for now |
| Public website | Included in the same web application |
| Admin dashboard | Included as authenticated role-based routes |
| Backend | Shared API and business logic |
| Architecture | Modular monolith |
| Frontend | Next.js + TypeScript |
| Backend | NestJS + TypeScript (recommended) |
| Database | PostgreSQL; PostGIS where needed |
| ORM | Drizzle ORM or Prisma; choose one and standardise |
| Storage | Private S3-compatible object storage |
| Geographic reach | India-wide, state and district aware |
| Initial languages | English and Hindi |
| Mission areas | Climate Action and Child Rights |
| Accounts | Public browsing without login; accounts for operational actions |
| Children | Public learning without child accounts in the MVP |
| Donations | Domestic donations only after legal and payment eligibility review |
| First release | Public information + projects + campaigns + volunteers + events + admin + verified impact |

---

## 17. Final recommendation

Build Maiterya first as a **single, responsive, web-based NGO management and community-impact platform**. Keep public information accessible to everyone and place operational tools behind secure, role-based access.

The first release should make it possible for Maiterya to publish its work, manage projects and campaigns, receive volunteer applications, organise events, record field activities and publish verified impact. Add payment processing only after the organisation's eligibility and finance processes are confirmed.

Do not build a native mobile application, multiple separate apps or microservices for this release. Keep the architecture modular and API-driven so a future mobile application can reuse the same backend without duplicating business rules or data.

**The first implementation milestone should be the shared foundation: database, authentication, permissions, geographic structure, CMS, public website shell and admin dashboard shell.** Once that foundation is stable, build Climate Action, Child Rights, projects, volunteers and impact workflows on top of it.

