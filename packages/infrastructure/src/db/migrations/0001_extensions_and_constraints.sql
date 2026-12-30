-- Extensions for fuzzy search and overlap exclusion constraints
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- Foreign key for accepted_reply_id (kept out of TS schema to avoid circular inference)
ALTER TABLE study_posts
  ADD CONSTRAINT study_posts_accepted_reply_fk
  FOREIGN KEY (accepted_reply_id)
  REFERENCES study_replies(id)
  ON DELETE SET NULL;

-- Prevent overlapping active bookings for the same tutor
ALTER TABLE tutoring_sessions
  ADD CONSTRAINT tutoring_sessions_no_tutor_overlap
  EXCLUDE USING gist (
    tutor_id WITH =,
    tstzrange(scheduled_start, scheduled_end, '[)') WITH &&
  )
  WHERE (status IN ('requested', 'confirmed', 'in_progress'));

-- Server-side fuzzy search GIN indexes
CREATE INDEX IF NOT EXISTS profiles_display_name_trgm_idx
  ON profiles USING gin (display_name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS tutor_profiles_headline_trgm_idx
  ON tutor_profiles USING gin (headline gin_trgm_ops);

CREATE INDEX IF NOT EXISTS subjects_name_trgm_idx
  ON subjects USING gin (name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS study_posts_title_trgm_idx
  ON study_posts USING gin (title gin_trgm_ops);

-- Seed the 12 canonical CIT subjects (idempotent)
INSERT INTO subjects (slug, name, sort_order) VALUES
  ('programming', 'Programming', 1),
  ('software-development', 'Software Development', 2),
  ('electronics', 'Electronics', 3),
  ('circuit-design', 'Circuit Design', 4),
  ('automotive', 'Automotive', 5),
  ('mechanical-systems', 'Mechanical Systems', 6),
  ('garments', 'Garments', 7),
  ('fashion-design', 'Fashion Design', 8),
  ('industrial-design', 'Industrial Design', 9),
  ('manufacturing', 'Manufacturing', 10),
  ('quality-control', 'Quality Control', 11),
  ('project-management', 'Project Management', 12)
ON CONFLICT (slug) DO NOTHING;

-- Defense in depth: enable default-deny RLS on all public tables
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', r.tablename);
  END LOOP;
END $$;