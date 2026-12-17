# CodeQuest: High-Level Design (HLD)

> Status: **Draft, waiting for approval.** The Low-Level Design (LLD) starts after this document is approved.

## 1. Purpose

CodeQuest is a gamified learning platform for **any subject**. It takes the bite-sized, habit-forming way of learning used by apps like Duolingo and applies it to course content that creators upload.

- A **Creator** uploads a whole course as a three-level outline: **Topics → Subtopics → Concepts**.
- The platform turns those concepts into short, interactive **lessons** made of exercises.
- A **Learner** works through a visual learning path. An assistant mascot guides them, and rewards, streaks, hearts and leagues keep them coming back.

The product will have its own name, mascot, art and copy. It uses common genre mechanics (streaks, XP, paths) but does not copy any other product's branding or characters.

## 2. Goals and Non-Goals

**Goals (v1)**
1. Creators can upload a structured course (about 15 topics × 10+ subtopics × N concepts) and publish it.
2. Exercises are generated automatically from concepts, and the creator can review and edit them.
3. Learners follow a path with bite-sized lessons (3–5 minutes each).
4. Gamification: XP, daily streak, streak freeze, hearts, gems, daily goal, achievements and a weekly league.
5. An assistant mascot gives hints, explains wrong answers, cheers the learner on and sends reminders.
6. Spaced-repetition review, so concepts the learner got wrong come back.

**Non-Goals (v1)**
- Native mobile apps. The web app is responsive and works as a PWA; native apps come later.
- Live classes, video hosting or social chat.
- Payments and subscriptions. The design leaves room for them, but they are not built in v1.
- Speech or pronunciation exercises.

## 3. Actors

| Actor | What they do |
|---|---|
| **Learner** | Enrolls in courses, takes lessons, earns rewards, keeps a streak |
| **Creator** | Uploads course content, reviews generated exercises, publishes, sees course analytics |
| **Admin** | Moderates courses and users, manages global settings and achievements |
| **Assistant (system)** | The mascot persona. It gives hints, explanations, encouragement and nudges |

## 4. Content Model (the core idea)

```
Course
 └── Topic            (~15 per course)      → shown as a "Unit" / section on the path
      └── Subtopic    (10+ per topic)       → shown as a "Node" (skill bubble) on the path
           └── Concept (N per subtopic)     → the atomic unit of knowledge (uploaded)
                └── Exercise (generated)    → questions built from a concept
```

How content maps to the learning experience:

- **Topic = Unit.** A themed section of the path with its own colour or banner. It ends with a **checkpoint** test.
- **Subtopic = Path node.** Each node has **levels** (for example 1 → 5). A level is one lesson.
- **Lesson.** A session of about 10–15 exercises drawn from the subtopic's concepts. Earlier levels are easier (recognition); later levels are harder (recall and application).
- **Concept.** What the creator uploads: a title, an explanation, and optionally examples, key terms, common mistakes and media.
- **Exercise.** Generated from a concept. Exercise types:
  - Multiple choice (single or multiple answers)
  - True / False
  - Fill in the blank (typed answer or word bank)
  - Match pairs (term ↔ definition)
  - Arrange in order (steps or sequence)
  - Flashcard (intro / teach card, not graded)
  - Short answer (graded by AI against the concept)
  - *(Course-type plugins later: code output, math input, image labelling)*

## 5. System Architecture

The recommended approach is a **modular monolith** for v1. It has clear module boundaries, so modules can be split into services later if they need to scale.

```mermaid
flowchart LR
  subgraph Clients
    W[Web App - Learner<br/>responsive / PWA]
    S[Creator Studio<br/>web]
    A[Admin Console]
  end

  W & S & A --> GW[API Gateway / BFF<br/>auth, rate limit]

  subgraph Core[Backend - Modular Monolith]
    AUTH[Identity & Auth]
    CNT[Content & Ingestion]
    GEN[Exercise Generation]
    LRN[Learning Engine<br/>path, sessions, grading, SRS]
    GAM[Gamification<br/>XP, streaks, hearts, gems, leagues, achievements]
    AST[Assistant / Mascot]
    NTF[Notifications]
    ANL[Analytics]
  end

  GW --> AUTH & CNT & LRN & GAM & AST & ANL
  CNT -- "course.uploaded" --> Q[(Job Queue)]
  Q --> GEN
  GEN --> LLM[[LLM Provider]]
  AST --> LLM
  LRN -- "lesson.completed" --> BUS((Event Bus))
  BUS --> GAM & ANL & NTF & AST
  NTF --> PUSH[Email / Web Push]

  subgraph Data
    PG[(PostgreSQL)]
    RD[(Redis<br/>cache, leaderboards, sessions)]
    OBJ[(Object Storage<br/>uploads, media)]
  end
  Core --> PG & RD
  CNT --> OBJ
```

### 5.1 Modules

| Module | Responsibility |
|---|---|
| **Identity & Auth** | Sign-up and login (email plus OAuth), roles (learner, creator, admin), user profile, timezone |
| **Content & Ingestion** | Accepts course uploads, validates the structure, stores Course → Topic → Subtopic → Concept, and manages versions (draft and published) |
| **Exercise Generation** | Async jobs that use an LLM to turn each concept into a pool of exercises at several difficulty levels. Results go into a creator review queue |
| **Learning Engine** | Enrollment, path unlocking, lesson session assembly, answer grading, mastery tracking, and spaced-repetition (SRS) scheduling |
| **Gamification** | XP, daily goal, streaks and streak freeze, hearts (lives), gems (currency), achievements and badges, weekly leagues and leaderboards, daily quests |
| **Assistant (Mascot)** | Persona-driven messages: lesson intros, hints, explanations of wrong answers grounded in the concept text, celebrations and reminder copy |
| **Notifications** | Streak reminders, "your league is ending" alerts, achievement unlocks, delivered by email and web push on a schedule |
| **Analytics** | Learner progress, creator course stats (drop-off points, hardest concepts), product metrics |

### 5.2 Proposed tech stack (can change)

| Layer | Choice | Why |
|---|---|---|
| Frontend | Next.js (React) + TypeScript, Tailwind, Framer Motion / Lottie for animations | Fast to build, good for animated and gamified UI, PWA support |
| Backend | Node.js (NestJS) + TypeScript | Same language as the frontend, modular structure |
| DB | PostgreSQL | Relational data fits the content hierarchy and progress tracking |
| Cache / realtime | Redis | Streak counters, leaderboards (sorted sets), session state |
| Queue | BullMQ (Redis) | Async exercise generation and scheduled notifications |
| Storage | S3-compatible | Uploaded files and media |
| LLM | Claude API | Exercise generation, short-answer grading, assistant replies |
| Auth | Auth.js / JWT + OAuth (Google) | |
| Hosting | Vercel (web) + a container host (API, workers) + managed Postgres/Redis | |

## 6. Key Flows

### 6.1 Course upload → publish

```mermaid
sequenceDiagram
  actor C as Creator
  participant S as Creator Studio
  participant CNT as Content
  participant Q as Queue
  participant GEN as Generator
  participant LLM

  C->>S: Upload course (JSON / CSV / Markdown template, or a doc to parse)
  S->>CNT: POST /courses/import
  CNT->>CNT: Validate structure (topics → subtopics → concepts)
  CNT-->>S: Draft created + validation report
  CNT->>Q: enqueue generate(concept) for each concept
  Q->>GEN: job
  GEN->>LLM: concept + exercise-type prompts
  LLM-->>GEN: exercises (structured JSON)
  GEN->>GEN: Validate (answer key present, no duplicates, difficulty tag)
  GEN->>CNT: Save exercises as "pending review"
  C->>S: Review / edit / regenerate exercises
  C->>S: Publish
  S->>CNT: Publish version v1 (immutable snapshot)
```

**Upload formats (v1):**
1. **Structured template** (JSON, or CSV / Excel with columns `topic, subtopic, concept_title, concept_body, examples…`). This is the main path.
2. **Markdown outline** (`#` topic, `##` subtopic, `###` concept).
3. *(v1.1)* PDF or DOCX. The LLM extracts the three levels, and the creator confirms the result.

### 6.2 Learner lesson session

```mermaid
sequenceDiagram
  actor L as Learner
  participant W as Web App
  participant LRN as Learning Engine
  participant AST as Assistant
  participant GAM as Gamification

  L->>W: Tap path node (subtopic, level n)
  W->>LRN: Start session
  LRN->>LRN: Build ~12 exercises: new concepts + due SRS reviews, matched to level difficulty
  LRN-->>W: Session + mascot intro line
  loop each exercise
    L->>W: Answer
    W->>LRN: Grade
    alt wrong
      LRN->>GAM: -1 heart
      LRN->>AST: Explain (concept-grounded)
      AST-->>W: Mascot explanation
      LRN->>LRN: Re-queue exercise at end of session
    end
  end
  LRN->>LRN: Update mastery + SRS schedule
  LRN-->>GAM: lesson.completed event
  GAM-->>W: XP earned, streak +1, quest progress, gems, achievements
  W-->>L: Celebration screen (mascot animation)
```

## 7. Gamification Design

| Mechanic | Rule (v1 default, configurable) |
|---|---|
| **XP** | +10 per lesson, plus bonuses for a perfect lesson, combo streaks and fast completion. Checkpoints give more |
| **Daily goal** | The learner picks 10 / 20 / 30 / 50 XP per day |
| **Streak** | +1 for each local calendar day (user's timezone) with at least one completed lesson. It resets after a missed day unless a freeze is used |
| **Streak freeze** | Bought with gems. Used automatically on a missed day. A learner can hold at most 2 |
| **Hearts** | 5 maximum. −1 per wrong answer. At 0 the learner must refill: wait (1 per ~4 hours), spend gems, or do a practice session |
| **Gems** | Earned from quests, achievements, league rank and chests. Spent on freezes, heart refills and cosmetics |
| **Leagues** | Weekly groups of about 30 learners ranked by XP. Top ranks go up a tier and bottom ranks go down. Tiers are themed (Bronze → … → Diamond) |
| **Achievements** | Milestones such as "7-day streak", "First topic complete" and "100 concepts mastered" |
| **Daily quests** | 3 small goals per day (for example "Get 5 in a row correct"), with a chest reward |
| **Mastery levels** | Each subtopic node shows its level (1–5). A topic is "Legendary" when all of its nodes are at maximum |
| **Review / Practice** | A practice hub built from SRS-due concepts and past mistakes. It also earns hearts back |

## 8. Assistant Mascot

- **Original character.** A new persona, for example a friendly fox or robot named "Quest". The name, art and personality will be decided at design time.
- **Where it appears:** onboarding, lesson intro, hint button, wrong-answer explanation, celebration screens, streak-at-risk nudges, and comeback messages after a break.
- **How it works:**
  - *Scripted lines* (templated and cheap) for common moments such as greetings, celebrations and reminders.
  - *LLM-generated lines* for hints and explanations. The model only sees the current concept's content (the answer is grounded in the concept), and the output is kept short and in the mascot's voice.
  - A mood state (happy, encouraging, worried, celebrating) drives which animation plays (Lottie or Rive).
- **Guardrails:** answers stay within the course content, there is a length limit, and repeated hint and explanation requests are cached.

## 9. High-Level Data Entities

```
User(id, name, email, role, timezone, daily_goal, created_at)
Course(id, creator_id, title, description, status, current_version)
CourseVersion(id, course_id, version_no, published_at)
Topic(id, course_version_id, order, title, description)
Subtopic(id, topic_id, order, title, levels_count)
Concept(id, subtopic_id, order, title, body, examples, key_terms, media)
Exercise(id, concept_id, type, difficulty, payload_json, answer_json, status)
Enrollment(user_id, course_id, course_version_id, started_at)
SubtopicProgress(user_id, subtopic_id, current_level, completed_at)
ConceptMastery(user_id, concept_id, strength, next_review_at, lapses)   -- SRS
LessonSession(id, user_id, subtopic_id, level, started_at, ended_at, xp, accuracy)
Attempt(session_id, exercise_id, answer, correct, time_ms)
Wallet(user_id, xp_total, gems, hearts, hearts_refill_at)
Streak(user_id, current, longest, last_active_date, freezes_held)
XpEvent(user_id, amount, source, created_at)
League(id, tier, week_start) / LeagueMember(league_id, user_id, weekly_xp)
Achievement(id, code, criteria) / UserAchievement(user_id, achievement_id, unlocked_at)
Quest(id, date, type, target) / UserQuest(user_id, quest_id, progress, claimed)
```

Published course versions cannot be changed. Learners stay on the version they enrolled in, so a creator's edits never break a learner's progress.

## 10. Non-Functional Requirements

| Area | Target |
|---|---|
| Performance | Lesson start < 500 ms. Answer grading < 150 ms (rule-based) or < 2 s (AI-graded) |
| Scale (v1) | About 10k monthly active learners and about 100 courses. Design for horizontal API scaling |
| Availability | 99.5% |
| Timezones | All streak and daily logic uses the user's local date |
| Cost control | Exercises are generated once per concept and cached. Assistant replies are cached. Cheaper models are used for hints |
| Security | Role-based access (RBAC). Creators can only edit their own courses. Uploads are scanned and size-limited |
| Accessibility | WCAG AA, full keyboard play, reduced-motion option |
| Observability | Structured logs, traces, and dashboards for generation jobs and LLM cost |

## 11. Phased Roadmap

| Phase | Scope |
|---|---|
| **P0: Foundation** | Repo setup, auth, data model, CI |
| **P1: MVP** | JSON/CSV upload → AI exercise generation → creator review → publish; learner path; 4 exercise types (MCQ, T/F, fill-blank, match); XP, streak, hearts; basic mascot (scripted lines) |
| **P2: Engagement** | Gems, streak freeze, daily goal, quests, achievements, AI mascot hints and explanations, SRS practice hub, notifications |
| **P3: Social & Scale** | Leagues and leaderboards, PDF/DOCX ingestion, creator analytics, more exercise types, PWA offline |
| **P4: Later** | Native mobile, monetisation, course-type plugins (code, math) |

## 12. Open Questions (please answer before LLD)

1. **Who can create courses?** Anyone (marketplace), or only approved creators or admins?
2. **Concept input:** Will creators upload only concept text, or also their own questions? (The current plan: the AI generates exercises and the creator reviews them.)
3. **Upload format priority:** Is a JSON/CSV template acceptable for v1, or is PDF/DOCX parsing needed from day one?
4. **Tech stack:** Are you happy with Next.js + NestJS + Postgres + Redis, or do you prefer something else (for example Python/FastAPI, Firebase/Supabase)?
5. **Course domain:** "CodeQuest" suggests programming courses. Should v1 include code-specific exercises, or stay subject-agnostic?
6. **Hearts:** Keep the hearts/lives mechanic, or make it optional per course (some learners find it punishing)?
7. **Mascot:** Do you have a character or name in mind, or should we propose a few?
