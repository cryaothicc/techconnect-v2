ALTER TYPE "public"."notification_type" ADD VALUE 'session_started' BEFORE 'observer_requested';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'session_completed' BEFORE 'observer_requested';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'session_no_show' BEFORE 'observer_requested';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'session_dropped' BEFORE 'observer_requested';--> statement-breakpoint
DROP INDEX "avail_override_tutor_date_idx";--> statement-breakpoint
DROP INDEX "weekly_avail_tutor_dow_idx";--> statement-breakpoint
CREATE UNIQUE INDEX "avail_override_tutor_date_uq" ON "tutor_availability_overrides" USING btree ("tutor_id","override_date");--> statement-breakpoint
CREATE UNIQUE INDEX "weekly_avail_tutor_dow_uq" ON "tutor_weekly_availability" USING btree ("tutor_id","day_of_week");--> statement-breakpoint
DO $$
DECLARE table_name text; role_name text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tutoring_sessions_no_tutor_overlap' AND conrelid = 'public.tutoring_sessions'::regclass) THEN
    ALTER TABLE public.tutoring_sessions ADD CONSTRAINT tutoring_sessions_no_tutor_overlap
      EXCLUDE USING gist (tutor_id WITH =, tstzrange(scheduled_start, scheduled_end, '[)') WITH &&)
      WHERE (status IN ('requested', 'confirmed', 'in_progress'));
  END IF;
  FOREACH table_name IN ARRAY ARRAY['tutor_weekly_availability', 'tutor_availability_overrides',
    'favorite_tutors', 'tutoring_sessions', 'notifications', 'tutor_profiles', 'tutor_subjects']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM PUBLIC', table_name);
    FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated']
    LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
        EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM %I', table_name, role_name);
      END IF;
    END LOOP;
  END LOOP;
END $$;