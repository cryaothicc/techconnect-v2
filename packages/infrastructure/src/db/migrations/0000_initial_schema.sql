CREATE TYPE "public"."app_role" AS ENUM('learner', 'tutor', 'admin');--> statement-breakpoint
CREATE TYPE "public"."consent_type" AS ENUM('privacy_policy', 'terms_and_honor_code', 'public_tutor_listing', 'session_recording');--> statement-breakpoint
CREATE TYPE "public"."moderation_status" AS ENUM('pending', 'approved', 'flagged', 'rejected', 'hidden');--> statement-breakpoint
CREATE TYPE "public"."notification_type" AS ENUM('session_requested', 'session_confirmed', 'session_cancelled', 'session_reminder', 'observer_requested', 'observer_approved', 'observer_revoked', 'resource_reviewed', 'verification_reviewed', 'commons_reply', 'commons_answer_accepted', 'tutor_invite', 'tip_recorded', 'moderation_notice', 'certificate_issued');--> statement-breakpoint
CREATE TYPE "public"."participant_role" AS ENUM('observer');--> statement-breakpoint
CREATE TYPE "public"."participant_status" AS ENUM('pending', 'approved', 'rejected', 'revoked');--> statement-breakpoint
CREATE TYPE "public"."report_category" AS ENUM('flirting_harassment', 'off_topic_dating', 'off_platform_solicitation', 'inappropriate_media', 'academic_dishonesty', 'spam');--> statement-breakpoint
CREATE TYPE "public"."report_status" AS ENUM('open', 'reviewing', 'actioned', 'dismissed');--> statement-breakpoint
CREATE TYPE "public"."report_target_type" AS ENUM('tutor_profile', 'tutoring_session', 'session_message', 'whiteboard', 'study_post', 'study_reply', 'resource');--> statement-breakpoint
CREATE TYPE "public"."scan_status" AS ENUM('pending', 'clean', 'quarantined');--> statement-breakpoint
CREATE TYPE "public"."session_mode" AS ENUM('scheduled', 'instant');--> statement-breakpoint
CREATE TYPE "public"."session_status" AS ENUM('requested', 'confirmed', 'in_progress', 'completed', 'cancelled', 'no_show', 'dropped');--> statement-breakpoint
CREATE TYPE "public"."strike_level" AS ENUM('warning', 'mute_48h', 'booking_pause_7d', 'suspension');--> statement-breakpoint
CREATE TYPE "public"."study_post_type" AS ENUM('question', 'study_note', 'resource_drop', 'reviewer_pack');--> statement-breakpoint
CREATE TYPE "public"."tip_provider" AS ENUM('qr_ph', 'gcash', 'maya', 'gotyme', 'seabank', 'bank_transfer', 'other');--> statement-breakpoint
CREATE TYPE "public"."tip_status" AS ENUM('pending', 'acknowledged', 'disputed', 'expired');--> statement-breakpoint
CREATE TYPE "public"."verification_status" AS ENUM('pending', 'approved', 'rejected', 'purged');--> statement-breakpoint
CREATE TYPE "public"."year_level" AS ENUM('1', '2', '3', '4', 'alumni');--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp,
	"refresh_token_expires_at" timestamp,
	"scope" text,
	"password" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "passkey" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text,
	"public_key" text NOT NULL,
	"user_id" text NOT NULL,
	"credential_id" text NOT NULL,
	"counter" integer NOT NULL,
	"device_type" text NOT NULL,
	"backed_up" boolean NOT NULL,
	"transports" text,
	"created_at" timestamp,
	"aaguid" text
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "announcements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"content" text NOT NULL,
	"published_by" text,
	"is_pinned" boolean DEFAULT false NOT NULL,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" text,
	"action" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"correlation_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reporter_id" text,
	"target_type" "report_target_type" NOT NULL,
	"target_id" text NOT NULL,
	"category" "report_category" NOT NULL,
	"details" text,
	"evidence_snapshot" jsonb,
	"status" "report_status" DEFAULT 'open' NOT NULL,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	"resolution_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "favorite_tutors" (
	"learner_id" text NOT NULL,
	"tutor_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "favorite_tutors_learner_id_tutor_id_pk" PRIMARY KEY("learner_id","tutor_id"),
	CONSTRAINT "favorite_tutors_not_self" CHECK ("favorite_tutors"."learner_id" <> "favorite_tutors"."tutor_id")
);
--> statement-breakpoint
CREATE TABLE "learner_interests" (
	"learner_id" text NOT NULL,
	"subject_id" uuid NOT NULL,
	CONSTRAINT "learner_interests_learner_id_subject_id_pk" PRIMARY KEY("learner_id","subject_id")
);
--> statement-breakpoint
CREATE TABLE "learner_profiles" (
	"user_id" text PRIMARY KEY NOT NULL,
	"learning_goals" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "moderation_strikes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"report_id" uuid,
	"level" "strike_level" NOT NULL,
	"reason" text NOT NULL,
	"expires_at" timestamp with time zone,
	"issued_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recipient_id" text NOT NULL,
	"type" "notification_type" NOT NULL,
	"title" text NOT NULL,
	"message" text NOT NULL,
	"related_entity_type" text,
	"related_entity_id" uuid,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "profiles" (
	"user_id" text PRIMARY KEY NOT NULL,
	"display_name" text NOT NULL,
	"program" text NOT NULL,
	"year_level" "year_level" NOT NULL,
	"bio" text,
	"avatar_object_key" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"is_verified_member" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "resources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"uploader_id" text NOT NULL,
	"subject_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"original_filename" text NOT NULL,
	"storage_object_key" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" bigint NOT NULL,
	"scan_status" "scan_status" DEFAULT 'pending' NOT NULL,
	"moderation_status" "moderation_status" DEFAULT 'pending' NOT NULL,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	"download_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "resources_size_positive" CHECK ("resources"."size_bytes" > 0),
	CONSTRAINT "resources_downloads_nonneg" CHECK ("resources"."download_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "review_tags" (
	"review_id" uuid NOT NULL,
	"tag" text NOT NULL,
	CONSTRAINT "review_tags_review_id_tag_pk" PRIMARY KEY("review_id","tag")
);
--> statement-breakpoint
CREATE TABLE "session_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"uploaded_by" text NOT NULL,
	"original_name" text NOT NULL,
	"storage_object_key" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" bigint NOT NULL,
	"scan_status" "scan_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "session_assets_size_positive" CHECK ("session_assets"."size_bytes" > 0)
);
--> statement-breakpoint
CREATE TABLE "session_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"author_id" text NOT NULL,
	"author_role" "app_role" NOT NULL,
	"topics_covered" text NOT NULL,
	"accomplishments" text,
	"homework" text,
	"next_steps" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"sender_id" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session_participants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"role" "participant_role" DEFAULT 'observer' NOT NULL,
	"status" "participant_status" DEFAULT 'pending' NOT NULL,
	"learner_approved_at" timestamp with time zone,
	"tutor_approved_at" timestamp with time zone,
	"revoked_by" text,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "session_participants_dual_consent" CHECK ("session_participants"."status" <> 'approved' OR ("session_participants"."learner_approved_at" IS NOT NULL AND "session_participants"."tutor_approved_at" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "session_reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"reviewer_id" text NOT NULL,
	"reviewee_id" text NOT NULL,
	"rating" smallint NOT NULL,
	"comment" text,
	"moderation_status" "moderation_status" DEFAULT 'approved' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "session_reviews_rating_range" CHECK ("session_reviews"."rating" BETWEEN 1 AND 5),
	CONSTRAINT "session_reviews_not_self" CHECK ("session_reviews"."reviewer_id" <> "session_reviews"."reviewee_id")
);
--> statement-breakpoint
CREATE TABLE "study_post_votes" (
	"post_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "study_post_votes_post_id_user_id_pk" PRIMARY KEY("post_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "study_posts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subject_id" uuid NOT NULL,
	"author_id" text NOT NULL,
	"post_type" "study_post_type" NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"accepted_reply_id" uuid,
	"honor_code_accepted_at" timestamp with time zone NOT NULL,
	"moderation_status" "moderation_status" DEFAULT 'approved' NOT NULL,
	"helpful_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "study_posts_helpful_nonneg" CHECK ("study_posts"."helpful_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "study_replies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"post_id" uuid NOT NULL,
	"author_id" text NOT NULL,
	"body" text NOT NULL,
	"moderation_status" "moderation_status" DEFAULT 'approved' NOT NULL,
	"helpful_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "study_replies_helpful_nonneg" CHECK ("study_replies"."helpful_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "study_reply_votes" (
	"reply_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "study_reply_votes_reply_id_user_id_pk" PRIMARY KEY("reply_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "subjects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" smallint DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tutor_availability_overrides" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tutor_id" text NOT NULL,
	"override_date" date NOT NULL,
	"is_available" boolean NOT NULL,
	"start_time" time,
	"end_time" time,
	"reason" text,
	CONSTRAINT "avail_override_time_valid" CHECK ("tutor_availability_overrides"."is_available" = false OR ("tutor_availability_overrides"."start_time" IS NOT NULL AND "tutor_availability_overrides"."end_time" IS NOT NULL AND "tutor_availability_overrides"."start_time" < "tutor_availability_overrides"."end_time"))
);
--> statement-breakpoint
CREATE TABLE "tutor_certificates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"certificate_code" text NOT NULL,
	"tutor_id" text NOT NULL,
	"total_completed_sessions" integer NOT NULL,
	"total_completed_minutes" integer NOT NULL,
	"period_start" date NOT NULL,
	"period_end" date NOT NULL,
	"pdf_object_key" text NOT NULL,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "tutor_certificates_period_valid" CHECK ("tutor_certificates"."period_end" >= "tutor_certificates"."period_start"),
	CONSTRAINT "tutor_certificates_sessions_pos" CHECK ("tutor_certificates"."total_completed_sessions" >= 0),
	CONSTRAINT "tutor_certificates_minutes_pos" CHECK ("tutor_certificates"."total_completed_minutes" >= 0)
);
--> statement-breakpoint
CREATE TABLE "tutor_profiles" (
	"user_id" text PRIMARY KEY NOT NULL,
	"headline" text NOT NULL,
	"is_verified_tutor" boolean DEFAULT false NOT NULL,
	"is_accepting_bookings" boolean DEFAULT true NOT NULL,
	"is_online_for_instant" boolean DEFAULT false NOT NULL,
	"completed_sessions_count" integer DEFAULT 0 NOT NULL,
	"completed_minutes_total" integer DEFAULT 0 NOT NULL,
	"avg_rating" numeric(3, 2),
	"reviews_count" integer DEFAULT 0 NOT NULL,
	"verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tutor_profiles_sessions_nonneg" CHECK ("tutor_profiles"."completed_sessions_count" >= 0),
	CONSTRAINT "tutor_profiles_minutes_nonneg" CHECK ("tutor_profiles"."completed_minutes_total" >= 0),
	CONSTRAINT "tutor_profiles_rating_range" CHECK ("tutor_profiles"."avg_rating" IS NULL OR ("tutor_profiles"."avg_rating" >= 1 AND "tutor_profiles"."avg_rating" <= 5))
);
--> statement-breakpoint
CREATE TABLE "tutor_subjects" (
	"tutor_id" text NOT NULL,
	"subject_id" uuid NOT NULL,
	CONSTRAINT "tutor_subjects_tutor_id_subject_id_pk" PRIMARY KEY("tutor_id","subject_id")
);
--> statement-breakpoint
CREATE TABLE "tutor_tip_methods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tutor_id" text NOT NULL,
	"provider" "tip_provider" NOT NULL,
	"display_label" text NOT NULL,
	"account_identifier_encrypted" text,
	"qr_object_key" text,
	"is_primary" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tutor_tips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid,
	"tutor_id" text NOT NULL,
	"tip_method_id" uuid,
	"donor_id" text,
	"is_anonymous" boolean DEFAULT false NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"currency" text DEFAULT 'PHP' NOT NULL,
	"reference_code" text,
	"proof_object_key" text,
	"status" "tip_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tutor_tips_amount_positive" CHECK ("tutor_tips"."amount" > 0),
	CONSTRAINT "tutor_tips_not_self" CHECK ("tutor_tips"."donor_id" IS NULL OR "tutor_tips"."donor_id" <> "tutor_tips"."tutor_id")
);
--> statement-breakpoint
CREATE TABLE "tutor_weekly_availability" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tutor_id" text NOT NULL,
	"day_of_week" smallint NOT NULL,
	"start_time" time NOT NULL,
	"end_time" time NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "weekly_avail_dow_range" CHECK ("tutor_weekly_availability"."day_of_week" BETWEEN 0 AND 6),
	CONSTRAINT "weekly_avail_time_order" CHECK ("tutor_weekly_availability"."start_time" < "tutor_weekly_availability"."end_time")
);
--> statement-breakpoint
CREATE TABLE "tutoring_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tutor_id" text NOT NULL,
	"learner_id" text NOT NULL,
	"subject_id" uuid NOT NULL,
	"mode" "session_mode" DEFAULT 'scheduled' NOT NULL,
	"status" "session_status" DEFAULT 'requested' NOT NULL,
	"topic_title" text NOT NULL,
	"problem_description" text NOT NULL,
	"problem_attachment_key" text,
	"scheduled_start" timestamp with time zone NOT NULL,
	"scheduled_end" timestamp with time zone NOT NULL,
	"started_at" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"chat_locked_at" timestamp with time zone,
	"allow_observers" boolean DEFAULT false NOT NULL,
	"livekit_room_name" text,
	"honor_code_accepted_at" timestamp with time zone NOT NULL,
	"cancel_reason" text,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tutoring_sessions_not_self" CHECK ("tutoring_sessions"."tutor_id" <> "tutoring_sessions"."learner_id"),
	CONSTRAINT "tutoring_sessions_time_order" CHECK ("tutoring_sessions"."scheduled_end" > "tutoring_sessions"."scheduled_start"),
	CONSTRAINT "tutoring_sessions_instant_no_observers" CHECK ("tutoring_sessions"."mode" <> 'instant' OR "tutoring_sessions"."allow_observers" = false)
);
--> statement-breakpoint
CREATE TABLE "user_blocks" (
	"blocker_id" text NOT NULL,
	"blocked_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_blocks_blocker_id_blocked_id_pk" PRIMARY KEY("blocker_id","blocked_id"),
	CONSTRAINT "user_blocks_not_self" CHECK ("user_blocks"."blocker_id" <> "user_blocks"."blocked_id")
);
--> statement-breakpoint
CREATE TABLE "user_consents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"consent_type" "consent_type" NOT NULL,
	"policy_version" text NOT NULL,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "user_roles" (
	"user_id" text NOT NULL,
	"role" "app_role" NOT NULL,
	"assigned_by" text,
	"assigned_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_roles_user_id_role_pk" PRIMARY KEY("user_id","role")
);
--> statement-breakpoint
CREATE TABLE "user_verifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"student_id_encrypted" text NOT NULL,
	"student_id_hash" text NOT NULL,
	"proof_object_key" text,
	"scan_status" "scan_status" DEFAULT 'pending' NOT NULL,
	"status" "verification_status" DEFAULT 'pending' NOT NULL,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	"rejection_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "whiteboard_states" (
	"session_id" uuid PRIMARY KEY NOT NULL,
	"scene_data" jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_by" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "passkey" ADD CONSTRAINT "passkey_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_published_by_user_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_reports" ADD CONSTRAINT "content_reports_reporter_id_user_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_reports" ADD CONSTRAINT "content_reports_reviewed_by_user_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "favorite_tutors" ADD CONSTRAINT "favorite_tutors_learner_id_profiles_user_id_fk" FOREIGN KEY ("learner_id") REFERENCES "public"."profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "favorite_tutors" ADD CONSTRAINT "favorite_tutors_tutor_id_tutor_profiles_user_id_fk" FOREIGN KEY ("tutor_id") REFERENCES "public"."tutor_profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner_interests" ADD CONSTRAINT "learner_interests_learner_id_learner_profiles_user_id_fk" FOREIGN KEY ("learner_id") REFERENCES "public"."learner_profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner_interests" ADD CONSTRAINT "learner_interests_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "learner_profiles" ADD CONSTRAINT "learner_profiles_user_id_profiles_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "moderation_strikes" ADD CONSTRAINT "moderation_strikes_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "moderation_strikes" ADD CONSTRAINT "moderation_strikes_report_id_content_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."content_reports"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "moderation_strikes" ADD CONSTRAINT "moderation_strikes_issued_by_user_id_fk" FOREIGN KEY ("issued_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipient_id_user_id_fk" FOREIGN KEY ("recipient_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resources" ADD CONSTRAINT "resources_uploader_id_profiles_user_id_fk" FOREIGN KEY ("uploader_id") REFERENCES "public"."profiles"("user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resources" ADD CONSTRAINT "resources_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "resources" ADD CONSTRAINT "resources_reviewed_by_user_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_tags" ADD CONSTRAINT "review_tags_review_id_session_reviews_id_fk" FOREIGN KEY ("review_id") REFERENCES "public"."session_reviews"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_assets" ADD CONSTRAINT "session_assets_session_id_tutoring_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."tutoring_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_assets" ADD CONSTRAINT "session_assets_uploaded_by_profiles_user_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."profiles"("user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_logs" ADD CONSTRAINT "session_logs_session_id_tutoring_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."tutoring_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_logs" ADD CONSTRAINT "session_logs_author_id_profiles_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."profiles"("user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_messages" ADD CONSTRAINT "session_messages_session_id_tutoring_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."tutoring_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_messages" ADD CONSTRAINT "session_messages_sender_id_profiles_user_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."profiles"("user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_participants" ADD CONSTRAINT "session_participants_session_id_tutoring_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."tutoring_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_participants" ADD CONSTRAINT "session_participants_user_id_profiles_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_participants" ADD CONSTRAINT "session_participants_revoked_by_user_id_fk" FOREIGN KEY ("revoked_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_reviews" ADD CONSTRAINT "session_reviews_session_id_tutoring_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."tutoring_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_reviews" ADD CONSTRAINT "session_reviews_reviewer_id_profiles_user_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."profiles"("user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_reviews" ADD CONSTRAINT "session_reviews_reviewee_id_profiles_user_id_fk" FOREIGN KEY ("reviewee_id") REFERENCES "public"."profiles"("user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_post_votes" ADD CONSTRAINT "study_post_votes_post_id_study_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."study_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_post_votes" ADD CONSTRAINT "study_post_votes_user_id_profiles_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_posts" ADD CONSTRAINT "study_posts_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_posts" ADD CONSTRAINT "study_posts_author_id_profiles_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."profiles"("user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_replies" ADD CONSTRAINT "study_replies_post_id_study_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."study_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_replies" ADD CONSTRAINT "study_replies_author_id_profiles_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."profiles"("user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_reply_votes" ADD CONSTRAINT "study_reply_votes_reply_id_study_replies_id_fk" FOREIGN KEY ("reply_id") REFERENCES "public"."study_replies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_reply_votes" ADD CONSTRAINT "study_reply_votes_user_id_profiles_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tutor_availability_overrides" ADD CONSTRAINT "tutor_availability_overrides_tutor_id_tutor_profiles_user_id_fk" FOREIGN KEY ("tutor_id") REFERENCES "public"."tutor_profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tutor_certificates" ADD CONSTRAINT "tutor_certificates_tutor_id_tutor_profiles_user_id_fk" FOREIGN KEY ("tutor_id") REFERENCES "public"."tutor_profiles"("user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tutor_profiles" ADD CONSTRAINT "tutor_profiles_user_id_profiles_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tutor_subjects" ADD CONSTRAINT "tutor_subjects_tutor_id_tutor_profiles_user_id_fk" FOREIGN KEY ("tutor_id") REFERENCES "public"."tutor_profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tutor_subjects" ADD CONSTRAINT "tutor_subjects_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tutor_tip_methods" ADD CONSTRAINT "tutor_tip_methods_tutor_id_tutor_profiles_user_id_fk" FOREIGN KEY ("tutor_id") REFERENCES "public"."tutor_profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tutor_tips" ADD CONSTRAINT "tutor_tips_session_id_tutoring_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."tutoring_sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tutor_tips" ADD CONSTRAINT "tutor_tips_tutor_id_profiles_user_id_fk" FOREIGN KEY ("tutor_id") REFERENCES "public"."profiles"("user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tutor_tips" ADD CONSTRAINT "tutor_tips_tip_method_id_tutor_tip_methods_id_fk" FOREIGN KEY ("tip_method_id") REFERENCES "public"."tutor_tip_methods"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tutor_tips" ADD CONSTRAINT "tutor_tips_donor_id_user_id_fk" FOREIGN KEY ("donor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tutor_weekly_availability" ADD CONSTRAINT "tutor_weekly_availability_tutor_id_tutor_profiles_user_id_fk" FOREIGN KEY ("tutor_id") REFERENCES "public"."tutor_profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tutoring_sessions" ADD CONSTRAINT "tutoring_sessions_tutor_id_profiles_user_id_fk" FOREIGN KEY ("tutor_id") REFERENCES "public"."profiles"("user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tutoring_sessions" ADD CONSTRAINT "tutoring_sessions_learner_id_profiles_user_id_fk" FOREIGN KEY ("learner_id") REFERENCES "public"."profiles"("user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tutoring_sessions" ADD CONSTRAINT "tutoring_sessions_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_blocks" ADD CONSTRAINT "user_blocks_blocker_id_user_id_fk" FOREIGN KEY ("blocker_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_blocks" ADD CONSTRAINT "user_blocks_blocked_id_user_id_fk" FOREIGN KEY ("blocked_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_consents" ADD CONSTRAINT "user_consents_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_assigned_by_user_id_fk" FOREIGN KEY ("assigned_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_verifications" ADD CONSTRAINT "user_verifications_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_verifications" ADD CONSTRAINT "user_verifications_reviewed_by_user_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "whiteboard_states" ADD CONSTRAINT "whiteboard_states_session_id_tutoring_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."tutoring_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "whiteboard_states" ADD CONSTRAINT "whiteboard_states_updated_by_profiles_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."profiles"("user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_userId_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "passkey_userId_idx" ON "passkey" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "passkey_credentialID_idx" ON "passkey" USING btree ("credential_id");--> statement-breakpoint
CREATE INDEX "session_userId_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "announcements_active_idx" ON "announcements" USING btree ("expires_at","published_at");--> statement-breakpoint
CREATE INDEX "audit_logs_entity_idx" ON "audit_logs" USING btree ("entity_type","entity_id","created_at");--> statement-breakpoint
CREATE INDEX "audit_logs_actor_idx" ON "audit_logs" USING btree ("actor_id","created_at");--> statement-breakpoint
CREATE INDEX "content_reports_status_created_idx" ON "content_reports" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "moderation_strikes_user_idx" ON "moderation_strikes" USING btree ("user_id","expires_at");--> statement-breakpoint
CREATE INDEX "notifications_recipient_created_idx" ON "notifications" USING btree ("recipient_id","read_at","created_at");--> statement-breakpoint
CREATE INDEX "resources_subject_status_idx" ON "resources" USING btree ("subject_id","moderation_status");--> statement-breakpoint
CREATE INDEX "session_assets_session_idx" ON "session_assets" USING btree ("session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "session_logs_session_author_uq" ON "session_logs" USING btree ("session_id","author_id");--> statement-breakpoint
CREATE INDEX "session_messages_session_created_idx" ON "session_messages" USING btree ("session_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "session_participants_session_user_uq" ON "session_participants" USING btree ("session_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "session_reviews_session_reviewer_uq" ON "session_reviews" USING btree ("session_id","reviewer_id");--> statement-breakpoint
CREATE INDEX "session_reviews_reviewee_idx" ON "session_reviews" USING btree ("reviewee_id","created_at");--> statement-breakpoint
CREATE INDEX "study_posts_subject_status_idx" ON "study_posts" USING btree ("subject_id","moderation_status","created_at");--> statement-breakpoint
CREATE INDEX "study_replies_post_created_idx" ON "study_replies" USING btree ("post_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "subjects_slug_uq" ON "subjects" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "avail_override_tutor_date_idx" ON "tutor_availability_overrides" USING btree ("tutor_id","override_date");--> statement-breakpoint
CREATE UNIQUE INDEX "tutor_certificates_code_uq" ON "tutor_certificates" USING btree ("certificate_code");--> statement-breakpoint
CREATE INDEX "tutor_profiles_discovery_idx" ON "tutor_profiles" USING btree ("is_verified_tutor","is_accepting_bookings");--> statement-breakpoint
CREATE INDEX "tutor_tip_methods_tutor_idx" ON "tutor_tip_methods" USING btree ("tutor_id","is_active");--> statement-breakpoint
CREATE INDEX "tutor_tips_tutor_idx" ON "tutor_tips" USING btree ("tutor_id","created_at");--> statement-breakpoint
CREATE INDEX "tutor_tips_donor_idx" ON "tutor_tips" USING btree ("donor_id","created_at");--> statement-breakpoint
CREATE INDEX "weekly_avail_tutor_dow_idx" ON "tutor_weekly_availability" USING btree ("tutor_id","day_of_week");--> statement-breakpoint
CREATE UNIQUE INDEX "tutoring_sessions_room_uq" ON "tutoring_sessions" USING btree ("livekit_room_name");--> statement-breakpoint
CREATE INDEX "tutoring_sessions_tutor_time_idx" ON "tutoring_sessions" USING btree ("tutor_id","scheduled_start","status");--> statement-breakpoint
CREATE INDEX "tutoring_sessions_learner_time_idx" ON "tutoring_sessions" USING btree ("learner_id","scheduled_start","status");--> statement-breakpoint
CREATE INDEX "user_consents_user_idx" ON "user_consents" USING btree ("user_id","consent_type");--> statement-breakpoint
CREATE UNIQUE INDEX "user_verifications_student_hash_uq" ON "user_verifications" USING btree ("student_id_hash");--> statement-breakpoint
CREATE INDEX "user_verifications_user_status_idx" ON "user_verifications" USING btree ("user_id","status");