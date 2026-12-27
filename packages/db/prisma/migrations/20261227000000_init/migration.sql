-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "email_verified_at" TIMESTAMPTZ(6),
    "password_hash" TEXT,
    "name" TEXT NOT NULL,
    "avatar_url" TEXT,
    "role" TEXT NOT NULL DEFAULT 'learner',
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "timezone_changed_at" TIMESTAMPTZ(6),
    "daily_goal_xp" INTEGER NOT NULL DEFAULT 20,
    "reminder_time" TIME(6),
    "hearts_enabled" BOOLEAN NOT NULL DEFAULT false,
    "hearts" INTEGER NOT NULL DEFAULT 5,
    "hearts_updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "gems" INTEGER NOT NULL DEFAULT 0,
    "streak_freezes" INTEGER NOT NULL DEFAULT 0,
    "total_xp" BIGINT NOT NULL DEFAULT 0,
    "active_path_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "oauth_accounts" (
    "provider" TEXT NOT NULL,
    "provider_user_id" TEXT NOT NULL,
    "user_id" UUID NOT NULL,

    CONSTRAINT "oauth_accounts_pkey" PRIMARY KEY ("provider","provider_user_id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "family_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_tokens" (
    "token_hash" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "purpose" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "used_at" TIMESTAMPTZ(6),

    CONSTRAINT "email_tokens_pkey" PRIMARY KEY ("token_hash")
);

-- CreateTable
CREATE TABLE "learning_paths" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "subject" TEXT NOT NULL,
    "goal" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "minutes_per_day" INTEGER NOT NULL,
    "target_date" DATE,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "version" INTEGER NOT NULL DEFAULT 0,
    "visibility" TEXT NOT NULL DEFAULT 'private',
    "share_slug" TEXT,
    "source_path_id" UUID,
    "copy_count" INTEGER NOT NULL DEFAULT 0,
    "rating_sum" INTEGER NOT NULL DEFAULT 0,
    "rating_count" INTEGER NOT NULL DEFAULT 0,
    "hidden_at" TIMESTAMPTZ(6),
    "published_at" TIMESTAMPTZ(6),
    "topic_count" INTEGER NOT NULL DEFAULT 0,
    "section_count" INTEGER NOT NULL DEFAULT 0,
    "question_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learning_paths_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "topics" (
    "id" UUID NOT NULL,
    "path_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "title" TEXT NOT NULL,

    CONSTRAINT "topics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subtopics" (
    "id" UUID NOT NULL,
    "topic_id" UUID NOT NULL,
    "path_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "title" TEXT NOT NULL,

    CONSTRAINT "subtopics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sections" (
    "id" UUID NOT NULL,
    "subtopic_id" UUID NOT NULL,
    "topic_id" UUID NOT NULL,
    "path_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "path_order" INTEGER NOT NULL,
    "title" TEXT NOT NULL,

    CONSTRAINT "sections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "items" (
    "id" UUID NOT NULL,
    "section_id" UUID NOT NULL,
    "path_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "options" JSONB,
    "answer" TEXT NOT NULL,
    "explanation" TEXT,
    "difficulty" SMALLINT NOT NULL DEFAULT 2,
    "match_key" TEXT NOT NULL,
    "source_row" INTEGER,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "imports" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "path_id" UUID NOT NULL,
    "file_key" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "prompt_version" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "row_count" INTEGER,
    "error_count" INTEGER NOT NULL DEFAULT 0,
    "warning_count" INTEGER NOT NULL DEFAULT 0,
    "issues" JSONB,
    "preview" JSONB,
    "parsed_key" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMPTZ(6),
    "confirmed_at" TIMESTAMPTZ(6),

    CONSTRAINT "imports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "section_progress" (
    "user_id" UUID NOT NULL,
    "section_id" UUID NOT NULL,
    "path_id" UUID NOT NULL,
    "unlocked_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(6),
    "crowns" SMALLINT NOT NULL DEFAULT 0,
    "best_score" SMALLINT NOT NULL DEFAULT 0,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_crown_on" DATE,

    CONSTRAINT "section_progress_pkey" PRIMARY KEY ("user_id","section_id")
);

-- CreateTable
CREATE TABLE "topic_progress" (
    "user_id" UUID NOT NULL,
    "topic_id" UUID NOT NULL,
    "checkpoint_passed_at" TIMESTAMPTZ(6),
    "best_score" SMALLINT NOT NULL DEFAULT 0,

    CONSTRAINT "topic_progress_pkey" PRIMARY KEY ("user_id","topic_id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "path_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "section_id" UUID,
    "topic_id" UUID,
    "puzzle_type" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active',
    "plan" JSONB NOT NULL,
    "cursor" INTEGER NOT NULL DEFAULT 0,
    "hearts_left" SMALLINT,
    "correct_count" INTEGER NOT NULL DEFAULT 0,
    "graded_count" INTEGER NOT NULL DEFAULT 0,
    "score" SMALLINT,
    "xp_earned" INTEGER,
    "result" JSONB,
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(6),
    "expires_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session_answers" (
    "id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "item_id" UUID,
    "step" INTEGER NOT NULL,
    "given_answer" TEXT,
    "result" TEXT NOT NULL,
    "is_retry" BOOLEAN NOT NULL DEFAULT false,
    "time_ms" INTEGER,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "session_answers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "xp_events" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "source" TEXT NOT NULL,
    "source_id" UUID NOT NULL,
    "amount" INTEGER NOT NULL,
    "local_date" DATE NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "xp_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "daily_activity" (
    "user_id" UUID NOT NULL,
    "local_date" DATE NOT NULL,
    "xp" INTEGER NOT NULL DEFAULT 0,
    "sessions" INTEGER NOT NULL DEFAULT 0,
    "goal_met" BOOLEAN NOT NULL DEFAULT false,
    "freeze_used" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "daily_activity_pkey" PRIMARY KEY ("user_id","local_date")
);

-- CreateTable
CREATE TABLE "user_streaks" (
    "user_id" UUID NOT NULL,
    "current" INTEGER NOT NULL DEFAULT 0,
    "longest" INTEGER NOT NULL DEFAULT 0,
    "last_counted_date" DATE,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_streaks_pkey" PRIMARY KEY ("user_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_active_path_id_idx" ON "users"("active_path_id");

-- CreateIndex
CREATE INDEX "oauth_accounts_user_id_idx" ON "oauth_accounts"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_tokens_user_id_idx" ON "refresh_tokens"("user_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_family_id_idx" ON "refresh_tokens"("family_id");

-- CreateIndex
CREATE INDEX "email_tokens_user_id_idx" ON "email_tokens"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "learning_paths_share_slug_key" ON "learning_paths"("share_slug");

-- CreateIndex
CREATE INDEX "learning_paths_owner_id_status_idx" ON "learning_paths"("owner_id", "status");

-- CreateIndex
CREATE INDEX "learning_paths_source_path_id_idx" ON "learning_paths"("source_path_id");

-- CreateIndex
CREATE UNIQUE INDEX "topics_path_id_position_key" ON "topics"("path_id", "position");

-- CreateIndex
CREATE INDEX "subtopics_path_id_idx" ON "subtopics"("path_id");

-- CreateIndex
CREATE UNIQUE INDEX "subtopics_topic_id_position_key" ON "subtopics"("topic_id", "position");

-- CreateIndex
CREATE INDEX "sections_topic_id_idx" ON "sections"("topic_id");

-- CreateIndex
CREATE UNIQUE INDEX "sections_subtopic_id_position_key" ON "sections"("subtopic_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "sections_path_id_path_order_key" ON "sections"("path_id", "path_order");

-- CreateIndex
CREATE INDEX "items_path_id_type_idx" ON "items"("path_id", "type");

-- CreateIndex
CREATE INDEX "items_path_id_match_key_idx" ON "items"("path_id", "match_key");

-- CreateIndex
CREATE UNIQUE INDEX "items_section_id_position_key" ON "items"("section_id", "position");

-- CreateIndex
CREATE INDEX "imports_user_id_created_at_idx" ON "imports"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "imports_path_id_idx" ON "imports"("path_id");

-- CreateIndex
CREATE INDEX "section_progress_user_id_path_id_idx" ON "section_progress"("user_id", "path_id");

-- CreateIndex
CREATE INDEX "section_progress_section_id_idx" ON "section_progress"("section_id");

-- CreateIndex
CREATE INDEX "section_progress_path_id_idx" ON "section_progress"("path_id");

-- CreateIndex
CREATE INDEX "topic_progress_topic_id_idx" ON "topic_progress"("topic_id");

-- CreateIndex
CREATE INDEX "sessions_user_id_status_idx" ON "sessions"("user_id", "status");

-- CreateIndex
CREATE INDEX "sessions_path_id_idx" ON "sessions"("path_id");

-- CreateIndex
CREATE INDEX "sessions_section_id_idx" ON "sessions"("section_id");

-- CreateIndex
CREATE INDEX "sessions_topic_id_idx" ON "sessions"("topic_id");

-- CreateIndex
CREATE INDEX "sessions_status_expires_at_idx" ON "sessions"("status", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "one_active_session" ON "sessions"("user_id", "kind") WHERE (status = 'active');

-- CreateIndex
CREATE INDEX "session_answers_item_id_idx" ON "session_answers"("item_id");

-- CreateIndex
CREATE UNIQUE INDEX "session_answers_session_id_step_key" ON "session_answers"("session_id", "step");

-- CreateIndex
CREATE INDEX "xp_events_user_id_created_at_idx" ON "xp_events"("user_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "xp_events_source_source_id_key" ON "xp_events"("source", "source_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_active_path_id_fkey" FOREIGN KEY ("active_path_id") REFERENCES "learning_paths"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "oauth_accounts" ADD CONSTRAINT "oauth_accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_tokens" ADD CONSTRAINT "email_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_paths" ADD CONSTRAINT "learning_paths_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_paths" ADD CONSTRAINT "learning_paths_source_path_id_fkey" FOREIGN KEY ("source_path_id") REFERENCES "learning_paths"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "topics" ADD CONSTRAINT "topics_path_id_fkey" FOREIGN KEY ("path_id") REFERENCES "learning_paths"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subtopics" ADD CONSTRAINT "subtopics_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "topics"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subtopics" ADD CONSTRAINT "subtopics_path_id_fkey" FOREIGN KEY ("path_id") REFERENCES "learning_paths"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sections" ADD CONSTRAINT "sections_subtopic_id_fkey" FOREIGN KEY ("subtopic_id") REFERENCES "subtopics"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sections" ADD CONSTRAINT "sections_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "topics"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sections" ADD CONSTRAINT "sections_path_id_fkey" FOREIGN KEY ("path_id") REFERENCES "learning_paths"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "items" ADD CONSTRAINT "items_section_id_fkey" FOREIGN KEY ("section_id") REFERENCES "sections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "items" ADD CONSTRAINT "items_path_id_fkey" FOREIGN KEY ("path_id") REFERENCES "learning_paths"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imports" ADD CONSTRAINT "imports_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imports" ADD CONSTRAINT "imports_path_id_fkey" FOREIGN KEY ("path_id") REFERENCES "learning_paths"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "section_progress" ADD CONSTRAINT "section_progress_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "section_progress" ADD CONSTRAINT "section_progress_section_id_fkey" FOREIGN KEY ("section_id") REFERENCES "sections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "section_progress" ADD CONSTRAINT "section_progress_path_id_fkey" FOREIGN KEY ("path_id") REFERENCES "learning_paths"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "topic_progress" ADD CONSTRAINT "topic_progress_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "topic_progress" ADD CONSTRAINT "topic_progress_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "topics"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_path_id_fkey" FOREIGN KEY ("path_id") REFERENCES "learning_paths"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_section_id_fkey" FOREIGN KEY ("section_id") REFERENCES "sections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "topics"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_answers" ADD CONSTRAINT "session_answers_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_answers" ADD CONSTRAINT "session_answers_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "xp_events" ADD CONSTRAINT "xp_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_activity" ADD CONSTRAINT "daily_activity_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_streaks" ADD CONSTRAINT "user_streaks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- ─────────────────────────────────────────────────────────────────────────────
-- Hand-written: CHECK constraints (LLD sections 3.1–3.5 and 3.7).
-- Prisma does not model CHECK constraints and leaves them in place on later
-- migrations. Allowed values must match the constants in @codequest/shared.
-- ─────────────────────────────────────────────────────────────────────────────

-- users
ALTER TABLE "users"
  ADD CONSTRAINT "users_email_lowercase" CHECK ("email" = lower("email")),
  ADD CONSTRAINT "users_role_check" CHECK ("role" IN ('learner', 'admin')),
  ADD CONSTRAINT "users_daily_goal_xp_check" CHECK ("daily_goal_xp" IN (10, 20, 50, 100)),
  ADD CONSTRAINT "users_hearts_check" CHECK ("hearts" BETWEEN 0 AND 5),
  ADD CONSTRAINT "users_gems_check" CHECK ("gems" >= 0),
  ADD CONSTRAINT "users_streak_freezes_check" CHECK ("streak_freezes" BETWEEN 0 AND 2),
  ADD CONSTRAINT "users_total_xp_check" CHECK ("total_xp" >= 0),
  ADD CONSTRAINT "users_name_length" CHECK (char_length("name") BETWEEN 1 AND 120);

ALTER TABLE "oauth_accounts"
  ADD CONSTRAINT "oauth_accounts_provider_check" CHECK ("provider" IN ('google'));

ALTER TABLE "email_tokens"
  ADD CONSTRAINT "email_tokens_purpose_check" CHECK ("purpose" IN ('verify', 'reset'));

-- learning content
ALTER TABLE "learning_paths"
  ADD CONSTRAINT "learning_paths_goal_check"
    CHECK ("goal" IN ('exam', 'interview', 'job', 'school', 'hobby', 'other')),
  ADD CONSTRAINT "learning_paths_level_check"
    CHECK ("level" IN ('beginner', 'intermediate', 'advanced')),
  ADD CONSTRAINT "learning_paths_minutes_per_day_check"
    CHECK ("minutes_per_day" IN (5, 10, 15, 20, 30)),
  ADD CONSTRAINT "learning_paths_status_check" CHECK ("status" IN ('draft', 'active', 'archived')),
  ADD CONSTRAINT "learning_paths_visibility_check"
    CHECK ("visibility" IN ('private', 'link', 'public')),
  ADD CONSTRAINT "learning_paths_counts_check"
    CHECK ("copy_count" >= 0 AND "rating_sum" >= 0 AND "rating_count" >= 0 AND "version" >= 0),
  ADD CONSTRAINT "learning_paths_subject_length" CHECK (char_length("subject") BETWEEN 1 AND 120),
  ADD CONSTRAINT "learning_paths_notes_length" CHECK (char_length("notes") <= 500);

ALTER TABLE "topics"
  ADD CONSTRAINT "topics_position_check" CHECK ("position" >= 1),
  ADD CONSTRAINT "topics_title_length" CHECK (char_length("title") BETWEEN 1 AND 120);

ALTER TABLE "subtopics"
  ADD CONSTRAINT "subtopics_position_check" CHECK ("position" >= 1),
  ADD CONSTRAINT "subtopics_title_length" CHECK (char_length("title") BETWEEN 1 AND 120);

ALTER TABLE "sections"
  ADD CONSTRAINT "sections_position_check" CHECK ("position" >= 1 AND "path_order" >= 1),
  ADD CONSTRAINT "sections_title_length" CHECK (char_length("title") BETWEEN 1 AND 120);

ALTER TABLE "items"
  ADD CONSTRAINT "items_type_check"
    CHECK ("type" IN ('note', 'mcq', 'true_false', 'fill_blank', 'flashcard')),
  ADD CONSTRAINT "items_difficulty_check" CHECK ("difficulty" BETWEEN 1 AND 3),
  ADD CONSTRAINT "items_options_mcq_only" CHECK (("type" = 'mcq') = ("options" IS NOT NULL)),
  ADD CONSTRAINT "items_question_length" CHECK (char_length("question") BETWEEN 1 AND 500),
  ADD CONSTRAINT "items_answer_length"
    CHECK (char_length("answer") BETWEEN 1 AND (CASE WHEN "type" = 'note' THEN 2000 ELSE 200 END)),
  ADD CONSTRAINT "items_explanation_length" CHECK (char_length("explanation") <= 1000);

-- imports
ALTER TABLE "imports"
  ADD CONSTRAINT "imports_status_check" CHECK ("status" IN
    ('processing', 'failed', 'ready_for_review', 'confirmed', 'discarded', 'expired')),
  ADD CONSTRAINT "imports_size_check" CHECK ("size_bytes" BETWEEN 0 AND 5242880),
  ADD CONSTRAINT "imports_counts_check" CHECK ("error_count" >= 0 AND "warning_count" >= 0);

-- progress and sessions
ALTER TABLE "section_progress"
  ADD CONSTRAINT "section_progress_crowns_check" CHECK ("crowns" BETWEEN 0 AND 3),
  ADD CONSTRAINT "section_progress_best_score_check" CHECK ("best_score" BETWEEN 0 AND 100);

ALTER TABLE "topic_progress"
  ADD CONSTRAINT "topic_progress_best_score_check" CHECK ("best_score" BETWEEN 0 AND 100);

ALTER TABLE "sessions"
  ADD CONSTRAINT "sessions_kind_check" CHECK ("kind" IN ('lesson', 'review', 'checkpoint', 'puzzle')),
  ADD CONSTRAINT "sessions_status_check" CHECK ("status" IN ('active', 'completed', 'abandoned')),
  ADD CONSTRAINT "sessions_score_check" CHECK ("score" BETWEEN 0 AND 100),
  ADD CONSTRAINT "sessions_target_check" CHECK (
    ("kind" = 'lesson' AND "section_id" IS NOT NULL) OR
    ("kind" = 'checkpoint' AND "topic_id" IS NOT NULL) OR
    ("kind" = 'puzzle' AND "puzzle_type" IS NOT NULL) OR
    ("kind" = 'review')
  );

ALTER TABLE "session_answers"
  ADD CONSTRAINT "session_answers_result_check"
    CHECK ("result" IN ('correct', 'almost', 'wrong', 'knew', 'didnt_know', 'seen'));

-- gamification
ALTER TABLE "xp_events"
  ADD CONSTRAINT "xp_events_source_check" CHECK ("source" IN
    ('lesson', 'review', 'checkpoint', 'puzzle', 'daily_challenge', 'achievement')),
  ADD CONSTRAINT "xp_events_amount_check" CHECK ("amount" > 0);

ALTER TABLE "daily_activity"
  ADD CONSTRAINT "daily_activity_counts_check" CHECK ("xp" >= 0 AND "sessions" >= 0);

ALTER TABLE "user_streaks"
  ADD CONSTRAINT "user_streaks_counts_check"
    CHECK ("current" >= 0 AND "longest" >= 0 AND "longest" >= "current");
