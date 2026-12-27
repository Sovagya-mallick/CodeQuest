# CodeQuest: High-Level Design (HLD)

| | |
|---|---|
| Status | Draft v0.1 |
| Last updated | 2026-12-27 |
| Scope | Product concept, system architecture, data model, main flows, roadmap |

---

## 1. What CodeQuest is

CodeQuest is a Duolingo-style learning app for **any subject the learner chooses**.

The app doesn't ship fixed courses. Each learner builds their own:

1. The learner tells us which subject they want to prepare, along with their goal, level and available time.
2. We give them a **ready-made prompt** built from those answers.
3. They paste the prompt into any AI tool (ChatGPT, Claude, Gemini, …), which returns a **CSV file** containing the roadmap: topics, subtopics, study sections, and the most important questions and answers.
4. They **upload the CSV** to CodeQuest. We check it, show a preview, and turn it into a **learning path**.
5. They work through the path one lesson at a time, with streaks, XP, puzzles and review sessions to keep them coming back.

### Why this approach works

- **No AI cost for us.** The learner runs the AI step in their own account. Our servers only parse a file.
- **Any subject.** DSA, system design, biology, UPSC history, a new language: anything an AI can structure.
- **The prompt is the product.** A well-designed prompt template plus strict file validation is what makes AI output dependable.

### Hierarchy of content

```
Subject  (e.g. "Data Structures & Algorithms")
 └── Topic       (e.g. "Arrays")
      └── Subtopic    (e.g. "Two Pointers")
           └── Section     (one lesson, e.g. "Pair sum in sorted array")
                └── Items       (study notes + questions)
```

A **Section** is one lesson, the unit a learner completes in a single sitting (about 5–10 minutes).
An **Item** is one card inside a lesson: either a short study note or a question.

On the path screen, each **Topic** is shown as a unit with its own colour and banner, and ends with a **checkpoint test** that mixes questions from all its subtopics. Each **Subtopic** is a node on the path, and its sections are the lessons inside that node.

CodeQuest is **general-purpose**: it works for any subject, not only programming. Coding-specific question types are planned for later (see section 15).

CodeQuest uses common learning-app mechanics (streaks, XP, a path), but has its own name, mascot (Pip the fox), art and copy. It doesn't copy Duolingo's branding or characters.

---

## 2. Goals and non-goals

### Goals (MVP)
- Onboarding: choose a subject, goal, level and daily time.
- Prompt generator that produces a copy-ready prompt from those answers.
- CSV upload with validation, clear error messages and a preview before import.
- Learning path view (topics → subtopics → sections) with sequential unlocking.
- Lesson player for study notes and question types (MCQ, true/false, fill in the blank, flashcard).
- Daily streak, XP and daily goal.

### Later goals
- Spaced-repetition review queue ("Practice" tab).
- Puzzle section (match pairs, timed challenges, scramble, …).
- Achievements, reminders and leagues/leaderboards.
- Editing a path inside the app, and re-importing an updated CSV.
- Mobile apps.
- Sharing paths with others (by link, then a public library).
- An optional "generate inside the app" mode that calls an AI API directly (planned for later, not in the first versions).

### Non-goals (for now)
- Hosting or writing course content ourselves.
- Running AI models on our servers in the MVP.
- Live classes, chat or teacher tools.

---

## 3. User journey

```mermaid
flowchart LR
    A[Sign up] --> B[Choose subject<br/>goal, level, daily time]
    B --> C[Get generated prompt]
    C --> D[Paste into any AI tool]
    D --> E[Download CSV from AI]
    E --> F[Upload CSV]
    F --> G{Valid?}
    G -- No --> H[Show errors +<br/>'fix-it' prompt]
    H --> D
    G -- Yes --> I[Preview path]
    I --> J[Confirm → path ready]
    J --> K[Daily lessons]
    K --> L[XP, streak, puzzles, review]
    L --> K
```

The **"fix-it" prompt** matters. If the AI's file has errors, we generate a second prompt that lists the exact problems ("Row 14: answer 'E' is not one of the options"). The learner pastes it into the same AI conversation, which corrects the file. Learners never have to edit a CSV by hand.

---

## 4. The CSV contract

This is the most important design decision. AI tools make mistakes, so the format must be **flat, simple to produce and strict to check**.

### Format: one row per item

Every row is one item (a note or a question), and it carries its full position in the hierarchy. A flat layout is much easier for an AI to produce correctly than a nested one.

| Column | Required | Example | Notes |
|---|---|---|---|
| `topic_no` | yes | `1` | Order of the topic |
| `topic` | yes | `Arrays` | |
| `subtopic_no` | yes | `2` | Order within the topic |
| `subtopic` | yes | `Two Pointers` | |
| `section_no` | yes | `1` | Order within the subtopic |
| `section` | yes | `Pair sum in sorted array` | One lesson |
| `item_type` | yes | `mcq` | `note`, `mcq`, `true_false`, `fill_blank`, `flashcard` |
| `question` | yes | `What is the time complexity…?` | For `note`, this is the note title |
| `option_a` … `option_d` | for `mcq` | `O(n)` | |
| `answer` | yes | `A` | `mcq`: letter; `true_false`: `TRUE`/`FALSE`; `fill_blank`/`flashcard`: the text; `note`: the note body |
| `explanation` | no | `Each pointer moves at most n times…` | Shown after answering |
| `difficulty` | no | `2` | 1 = easy, 2 = medium, 3 = hard |

Example rows:

```csv
topic_no,topic,subtopic_no,subtopic,section_no,section,item_type,question,option_a,option_b,option_c,option_d,answer,explanation,difficulty
1,Arrays,1,Basics,1,What is an array,note,Arrays in one line,,,,,"An array stores elements in contiguous memory, so index access is O(1).",,1
1,Arrays,1,Basics,1,What is an array,mcq,Time to access arr[i]?,O(1),O(log n),O(n),O(n^2),A,Address is computed directly from the index.,1
1,Arrays,1,Basics,1,What is an array,true_false,Inserting at the start of an array is O(1).,,,,,FALSE,All elements must shift right.,1
```

### Rules the importer enforces
- The header must match exactly. Column names are matched case-insensitively and surrounding spaces are trimmed.
- Required fields must not be empty. `item_type` must be one of the allowed values.
- An `mcq` needs at least 2 options, and the `answer` letter must point to a non-empty option.
- Order numbers must be positive integers. The same number must always carry the same name (for example, topic 1 can't be "Arrays" in one row and "Strings" in another).
- Limits: maximum file size 5 MB, maximum 5,000 rows, maximum text length per cell.
- Every error is reported **with its row number and a plain-language reason**. We list all errors at once, not one at a time.

Later, we can also accept **JSON** as an alternative upload format. Some AI tools produce JSON more reliably than CSV, especially for long answers that contain commas or line breaks.

### The prompt template

The generated prompt is filled in from the learner's onboarding answers and always includes:
- Subject, goal (exam, interview, hobby), current level, target date and minutes per day.
- Desired size (for example 8–12 topics, 3–5 subtopics each, 2–4 sections each, 5–10 items per section).
- The **exact header line** and 2–3 example rows.
- Formatting rules: "Output only the CSV, no extra text, no code fences; put any field containing a comma or line break in double quotes."
- Content rules: "Start each section with one `note`, then questions; mix question types; order sections from basic to advanced; give a short explanation for every question."

Prompt templates are **versioned** (`prompt_version` is stored with each import), so we can measure which version produces the fewest errors and improve it over time.

---

## 5. System architecture

The recommendation is a **modular monolith**: one backend codebase split into clear modules. It's fast to build and cheap to run, and individual modules can be split out later if load requires it.

```mermaid
flowchart TB
    subgraph Client
        W[Web app<br/>Next.js, installable PWA]
        M[Mobile app<br/>React Native - later]
    end

    subgraph Backend["Backend API (modular monolith)"]
        AUTH[Auth & Users]
        ONB[Onboarding &<br/>Prompt Generator]
        IMP[Import Service<br/>parse, validate, preview]
        PATH[Learning Path Service]
        LES[Lesson & Review Engine]
        GAM[Gamification<br/>XP, streaks, achievements]
        PUZ[Puzzle Generator]
        NOTI[Notifications]
    end

    subgraph Data
        PG[(PostgreSQL<br/>main database)]
        RD[(Redis<br/>cache, leaderboards, job queue)]
        S3[(Object storage<br/>uploaded CSV files)]
    end

    WK[Background worker<br/>imports, reminders, daily streak checks]

    W --> Backend
    M --> Backend
    Backend --> PG
    Backend --> RD
    IMP --> S3
    RD --> WK
    WK --> PG
    WK --> NOTI
```

### Modules

| Module | Responsibility |
|---|---|
| **Auth & Users** | Sign up/in (email and Google), profile, time zone, daily goal |
| **Onboarding & Prompt Generator** | Collects subject, goal and level; fills the versioned prompt template; produces "fix-it" prompts from import errors |
| **Import Service** | Stores the raw file, parses it, validates it, builds a preview tree, and creates the path once the learner confirms |
| **Learning Path Service** | Path, topics, subtopics, sections; unlock rules; progress percentage |
| **Lesson & Review Engine** | Builds lesson sessions, checks answers, records attempts, runs spaced repetition for reviews |
| **Gamification** | XP, daily goal, streaks, streak freezes, achievements, leagues (later) |
| **Puzzle Generator** | Builds puzzles automatically from the learner's own items (no AI needed) |
| **Notifications** | Streak reminders and "your streak is at risk" alerts by email or push |

### Suggested tech stack

These are recommendations. Any stack the developer is comfortable with will work.

| Layer | Choice | Why |
|---|---|---|
| Frontend | Next.js + TypeScript + Tailwind | One codebase for web; can be installed as a PWA on phones |
| Animations | Framer Motion + Lottie | The Duolingo-style feel (celebrations, progress bars) |
| Backend | Node.js + TypeScript (NestJS, or Next.js API routes for the MVP) | Same language on frontend and backend |
| Database | PostgreSQL | Relational data (hierarchy, progress) suits it well |
| Cache / queue | Redis + BullMQ | Background imports, reminders, leaderboards |
| File storage | S3-compatible storage (S3, Cloudflare R2, Supabase Storage) | Keeps the raw uploads |
| CSV parsing | Papa Parse | Handles quoted fields and line breaks inside cells correctly |
| Validation | Zod | One schema used by both frontend and backend |
| Auth | Auth.js or Supabase Auth | Fast to set up |
| Hosting | Vercel (web) + Railway/Render/Fly (API, worker) + managed Postgres | Low cost at the start |
| Mobile (later) | React Native (Expo) | Reuses TypeScript types and logic |

---

## 6. Key flows

### 6.1 CSV import

```mermaid
sequenceDiagram
    actor U as Learner
    participant FE as Web app
    participant API as Import Service
    participant S3 as File storage
    participant Q as Job queue / worker
    participant DB as PostgreSQL

    U->>FE: Upload CSV
    FE->>FE: Quick checks (size, extension, header)
    FE->>API: POST /imports (file)
    API->>S3: Store raw file
    API->>DB: Create import (status = processing)
    API->>Q: Enqueue parse job
    API-->>FE: import_id
    Q->>S3: Read file
    Q->>Q: Parse → normalize → validate
    alt Errors found
        Q->>DB: Save errors (row, column, reason), status = failed
        FE->>API: GET /imports/{id}
        API-->>FE: Errors + fix-it prompt
    else Valid
        Q->>DB: Save preview tree, status = ready_for_review
        FE->>API: GET /imports/{id}
        API-->>FE: Preview (counts per topic, sample items)
        U->>FE: Confirm
        FE->>API: POST /imports/{id}/confirm
        API->>DB: Create path, topics, subtopics, sections, items (one transaction)
        API-->>FE: path_id → path ready
    end
```

Small files (most of them) can be processed straight away without the queue. The queue keeps large files from slowing down the API.

### 6.2 Lesson session

1. The learner opens the next unlocked section.
2. The engine builds the session: the section's `note` first, then its questions in a mixed order. A few due review items from earlier sections can be added.
3. Each answer is checked straight away, and the explanation is shown.
4. Wrong answers come back again at the end of the session.
5. At the end:
   - The attempt is saved.
   - XP is awarded (base XP plus bonuses for accuracy and a perfect lesson).
   - Today counts toward the streak.
   - The next section unlocks once the score passes the threshold (for example 70%).
   - Spaced-repetition data is updated for each item.

### 6.3 Answer checking
- `mcq` and `true_false`: exact match.
- `fill_blank`: case-insensitive, trimmed and with punctuation removed. A small typo tolerance (edit distance) gives an "almost correct" result.
- `flashcard`: the learner flips the card and rates themselves ("I knew it" / "I didn't").

---

## 7. Gamification design

| Feature | How it works |
|---|---|
| **XP** | Earned per lesson, review and puzzle. Stored as individual events, so totals and leaderboards can be recalculated |
| **Daily goal** | XP target per day (for example 20/50/100), chosen during onboarding |
| **Streak** | A day counts if the learner earns any XP that day **in their own time zone**. The streak breaks if a whole local day passes with no activity |
| **Streak freeze** | Earned with in-app gems (never sold for real money); covers one missed day automatically |
| **Achievements** | Examples: "7-day streak", "First topic completed", "100 questions right", "Perfect week" |
| **Hearts** (optional) | Lose one per wrong answer and refill over time. **Off by default**, because some learners find it discouraging; the learner can turn it on |
| **Gems** | In-app currency earned only from goals and achievements (no purchases, since the app is free); spent on streak freezes and cosmetic items |
| **Mastery levels** | Each section moves through 0 → 1 → 2 → 3 crowns as it is repeated and reviewed |
| **Leagues** (later) | Weekly XP leaderboard groups of about 30 learners; promotion and relegation |
| **Reminders** | Notification at the learner's chosen time; "streak at risk" alert in the evening if they haven't practised |

### Streak calculation
We store one row per learner per **local date** with activity (`daily_activity`). The current streak is the number of consecutive dates ending today or yesterday. A freeze fills in a missed date. A background job runs each hour, finds learners whose local day has just ended, and applies freezes or resets their streak.

---

### Assistant mascot
**Pip**, a friendly fox, is CodeQuest's mascot. Pip appears during onboarding, at the start of lessons, after wrong answers, on celebration screens and in "streak at risk" reminders. In the MVP all of its lines are **scripted templates**, so there is no AI cost. Its mood (happy, encouraging, worried, celebrating) controls which animation plays (Lottie or Rive). AI-written hints that use only the current item's content can be added later, together with the optional in-app AI mode.

---

## 8. Spaced repetition (review)

Every question a learner has answered gets a review schedule. We start with the simple **SM-2** algorithm (as used by Anki):

- A correct answer increases the interval before the next review (1 day → 3 days → 7 days → …).
- A wrong answer resets the interval to 1 day.
- The **Practice** tab offers a session of items that are due today.

The schedule is stored per learner per item, so it can later be replaced with a stronger algorithm such as FSRS without changing anything else.

---

## 9. Puzzle section

Puzzles are generated **automatically from the learner's own items**, so there is no extra content work and no AI cost.

| Puzzle | Built from |
|---|---|
| **Match pairs** | Pick 5 flashcards or short Q&A items; the learner matches questions to answers against the clock |
| **True or false blitz** | Real statements, plus false ones made by swapping answers between items; 60-second round |
| **Word scramble** | Short `fill_blank` answers with the letters shuffled |
| **Fill the gap** | Hide a key term from a `note` |
| **Speed round** | Mixed MCQs; score depends on speed and accuracy |
| **Daily challenge** | One puzzle per day, the same for that learner all day, with bonus XP |

---

## 10. Sharing paths

Learners can share the paths they build, so one good roadmap can help many people.

| Visibility | Who can see it |
|---|---|
| **Private** (default) | Only the owner |
| **Link** | Anyone with the link |
| **Public** | Anyone; also listed in the public **Library**, searchable by subject |

How it works:
- Another learner who opens a shared path can **copy it** into their own account. The copy is a snapshot: they get their own progress, streak and reviews, and later edits by the original owner don't change their copy.
- The Library shows the subject, size (topics and questions), how many times the path was copied, and ratings. Each path credits its original creator.
- Anyone can **report** a public path (wrong answers, spam, offensive content). Reported paths go to an admin review queue, and a path with several reports is hidden until it is reviewed.
- Before a path becomes public, it passes automatic checks: the same CSV validation as an import, plus a basic filter for offensive words. Its owner must also have completed at least one lesson in it.
- Sharing by link comes in Phase 2; the public Library, ratings and moderation in Phase 3.

---

## 11. Data model

```mermaid
erDiagram
    USER ||--o{ LEARNING_PATH : owns
    USER ||--o{ IMPORT : uploads
    USER ||--o{ DAILY_ACTIVITY : has
    USER ||--o{ XP_EVENT : earns
    USER ||--o{ USER_ACHIEVEMENT : unlocks
    LEARNING_PATH ||--o{ TOPIC : contains
    TOPIC ||--o{ SUBTOPIC : contains
    SUBTOPIC ||--o{ SECTION : contains
    SECTION ||--o{ ITEM : contains
    IMPORT |o--o| LEARNING_PATH : creates
    USER ||--o{ LESSON_ATTEMPT : makes
    SECTION ||--o{ LESSON_ATTEMPT : for
    LESSON_ATTEMPT ||--o{ ATTEMPT_ANSWER : includes
    ITEM ||--o{ ATTEMPT_ANSWER : answered
    USER ||--o{ ITEM_REVIEW_STATE : tracks
    ITEM ||--o{ ITEM_REVIEW_STATE : scheduled
    USER ||--o{ SECTION_PROGRESS : tracks
    SECTION ||--o{ SECTION_PROGRESS : progress

    USER {
        uuid id
        string email
        string name
        string timezone
        int daily_goal_xp
        int streak_freezes
    }
    LEARNING_PATH {
        uuid id
        uuid user_id
        string subject
        string goal
        string level
        string status
        string visibility
        uuid source_path_id
        int copy_count
    }
    TOPIC {
        uuid id
        uuid path_id
        int position
        string title
    }
    SUBTOPIC {
        uuid id
        uuid topic_id
        int position
        string title
    }
    SECTION {
        uuid id
        uuid subtopic_id
        int position
        string title
    }
    ITEM {
        uuid id
        uuid section_id
        int position
        string type
        text question
        json options
        text answer
        text explanation
        int difficulty
    }
    IMPORT {
        uuid id
        uuid user_id
        string file_key
        string prompt_version
        string status
        json errors
        json preview
    }
    SECTION_PROGRESS {
        uuid user_id
        uuid section_id
        bool unlocked
        int crowns
        int best_score
    }
    LESSON_ATTEMPT {
        uuid id
        uuid user_id
        uuid section_id
        int score
        int xp_earned
        timestamp completed_at
    }
    ATTEMPT_ANSWER {
        uuid attempt_id
        uuid item_id
        text given_answer
        bool correct
        int time_ms
    }
    ITEM_REVIEW_STATE {
        uuid user_id
        uuid item_id
        float ease
        int interval_days
        date due_date
    }
    DAILY_ACTIVITY {
        uuid user_id
        date local_date
        int xp
        bool freeze_used
    }
    XP_EVENT {
        uuid id
        uuid user_id
        string source
        int amount
        timestamp created_at
    }
    USER_ACHIEVEMENT {
        uuid user_id
        string achievement_code
        timestamp unlocked_at
    }
```

Notes:
- A path copied from a shared path keeps a link to its original (`source_path_id`), which is used for credit and copy counts.
- A learner can have **several learning paths** (one per subject) and switch between them.
- Re-importing a CSV for an existing path creates a **new version**. Progress carries over for items that match (same topic, subtopic, section and question text).

---

## 12. Main API endpoints (REST)

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/auth/signup`, `/auth/login` | Accounts |
| POST | `/onboarding` | Save subject, goal, level, daily time |
| GET | `/paths/{id}/prompt` | Get the generated prompt |
| POST | `/imports` | Upload a CSV |
| GET | `/imports/{id}` | Status, errors, fix-it prompt, preview |
| POST | `/imports/{id}/confirm` | Create the learning path |
| GET | `/paths`, `/paths/{id}` | List paths; path tree with progress |
| POST | `/sections/{id}/sessions` | Start a lesson |
| POST | `/sessions/{id}/answers` | Submit an answer |
| POST | `/sessions/{id}/complete` | Finish; returns XP, streak, unlocks |
| GET | `/review/session` | Due review items |
| GET | `/puzzles/daily`, `/puzzles/{type}` | Puzzles |
| GET | `/me/stats` | XP, streak, achievements |
| PATCH | `/paths/{id}/visibility` | Make a path private, link-only or public |
| GET | `/library` | Browse and search public paths |
| POST | `/paths/{id}/copy` | Copy a shared path into your account |
| POST | `/paths/{id}/report` | Report a public path |

---

## 13. Non-functional requirements

| Area | Approach |
|---|---|
| **Security** | Uploaded content is treated as untrusted. It is rendered as plain text or sanitized Markdown, never as raw HTML, to prevent script injection. File type and size are checked on the server, not only in the browser. When we export data back to CSV, cells starting with `=`, `+`, `-` or `@` are escaped so they can't run as spreadsheet formulas. |
| **Privacy** | Paths are private to their owner by default. Learners can delete their data. |
| **Performance** | Lesson screens load in under 1 second. Path trees and progress are cached per learner. A typical import (≤ 1,000 rows) finishes in under 5 seconds. |
| **Reliability** | The path is created in one database transaction, so a failed import never leaves a half-built path behind. Daily backups. |
| **Scale** | A single API instance and one database handle early growth (thousands of learners). The worker and the database read load can be scaled separately later. |
| **Observability** | Error tracking (Sentry), product analytics (PostHog), import success rate per prompt version. |
| **Accessibility** | Keyboard navigation, readable contrast, screen-reader labels, no colour-only feedback. |

---

## 14. Risks and mitigations

| Risk | Mitigation |
|---|---|
| AI output breaks the CSV format | Strict prompt with an exact header and examples; tolerant parser; all errors listed with row numbers; one-click fix-it prompt; JSON as an alternative format |
| AI gives **wrong answers** | "Report this question" button; editing items inside the app; explanations shown so mistakes are easier to notice; prompt asks the AI to double-check its answers |
| The extra AI step puts new learners off | A 3-step guide with screenshots; one-click copy; sample CSVs to try straight away; later an optional in-app generation mode |
| Learners lose interest | Streaks, daily goal, reminders, short lessons and daily puzzles; track retention from day 1 |
| Very large or abusive uploads | Size and row limits, per-user rate limits, server-side validation |

---

## 15. Delivery roadmap

| Phase | Scope |
|---|---|
| **Phase 0: Foundations** | Repo setup, database schema, auth, CI, deployment |
| **Phase 1: MVP** | Onboarding, prompt generator, CSV import with validation and preview, path view, lesson player (note, MCQ, true/false, fill in the blank, flashcard), XP, streak, daily goal |
| **Phase 2: Engagement** | Spaced-repetition review, puzzle section, achievements, streak freeze, reminders, in-app item editing, CSV re-import with versioning, sharing paths by link |
| **Phase 3: Growth** | Public Library with ratings and moderation, leagues and leaderboards, JSON import, mobile app |
| **Later (confirmed)** | Coding-specific question types, asked as multiple choice (for example "What does this code print?", "Which line has the bug?"), with code shown in a formatted block |
| **Later** | Optional in-app AI generation |

---

## 16. Decisions

### Decided (2026-12-27)
1. **Web first.** An installable web app (PWA) comes first; mobile apps come in Phase 3.
2. **Free.** No paid tier and no purchases. Gems and streak freezes are earned only through learning.
3. **Sharing: yes.** Learners can share paths by link and publish them to a public Library (see section 10).
4. **In-app AI generation: later, not now.** Learners use the copy-paste prompt for now. Because the app is free, when this is added it should either use the learner's own AI API key or come with a small daily limit, so costs stay under control.

5. **Mascot: Pip the fox.** Art and personality will be designed with the UI.
6. **General-purpose for now.** No coding-specific question types in the first versions. They will definitely be added later, as multiple-choice questions about code (see section 15).
