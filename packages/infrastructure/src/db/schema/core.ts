import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from './auth';

// Enums
export const appRoleEnum = pgEnum('app_role', ['learner', 'tutor', 'admin']);

export const yearLevelEnum = pgEnum('year_level', ['1', '2', '3', '4', 'alumni']);

export const verificationStatusEnum = pgEnum('verification_status', [
  'pending',
  'approved',
  'rejected',
  'purged',
]);

export const consentTypeEnum = pgEnum('consent_type', [
  'privacy_policy',
  'terms_and_honor_code',
  'public_tutor_listing',
  'session_recording',
]);

export const sessionModeEnum = pgEnum('session_mode', ['scheduled', 'instant']);

export const sessionStatusEnum = pgEnum('session_status', [
  'requested',
  'confirmed',
  'in_progress',
  'completed',
  'cancelled',
  'no_show',
  'dropped',
]);

export const participantRoleEnum = pgEnum('participant_role', ['observer']);

export const participantStatusEnum = pgEnum('participant_status', [
  'pending',
  'approved',
  'rejected',
  'revoked',
]);

export const moderationStatusEnum = pgEnum('moderation_status', [
  'pending',
  'approved',
  'flagged',
  'rejected',
  'hidden',
]);

export const scanStatusEnum = pgEnum('scan_status', ['pending', 'clean', 'quarantined']);

export const studyPostTypeEnum = pgEnum('study_post_type', [
  'question',
  'study_note',
  'resource_drop',
  'reviewer_pack',
]);

export const tipProviderEnum = pgEnum('tip_provider', [
  'qr_ph',
  'gcash',
  'maya',
  'gotyme',
  'seabank',
  'bank_transfer',
  'other',
]);

export const tipStatusEnum = pgEnum('tip_status', [
  'pending',
  'acknowledged',
  'disputed',
  'expired',
]);

export const notificationTypeEnum = pgEnum('notification_type', [
  'session_requested',
  'session_confirmed',
  'session_cancelled',
  'session_reminder',
  'session_started',
  'session_completed',
  'session_no_show',
  'session_dropped',
  'observer_requested',
  'observer_approved',
  'observer_revoked',
  'resource_reviewed',
  'verification_reviewed',
  'commons_reply',
  'commons_answer_accepted',
  'tutor_invite',
  'tip_recorded',
  'moderation_notice',
  'certificate_issued',
]);

export const reportTargetTypeEnum = pgEnum('report_target_type', [
  'tutor_profile',
  'tutoring_session',
  'session_message',
  'whiteboard',
  'study_post',
  'study_reply',
  'resource',
]);

export const reportCategoryEnum = pgEnum('report_category', [
  'flirting_harassment',
  'off_topic_dating',
  'off_platform_solicitation',
  'inappropriate_media',
  'academic_dishonesty',
  'spam',
]);

export const reportStatusEnum = pgEnum('report_status', [
  'open',
  'reviewing',
  'actioned',
  'dismissed',
]);

export const strikeLevelEnum = pgEnum('strike_level', [
  'warning',
  'mute_48h',
  'booking_pause_7d',
  'suspension',
]);

// Identity, Roles, Consents & Verifications
export const userRoles = pgTable(
  'user_roles',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    role: appRoleEnum('role').notNull(),
    assignedBy: text('assigned_by').references(() => user.id, { onDelete: 'set null' }),
    assignedAt: timestamp('assigned_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.role] })],
);

export const userConsents = pgTable(
  'user_consents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    consentType: consentTypeEnum('consent_type').notNull(),
    policyVersion: text('policy_version').notNull(),
    grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (t) => [index('user_consents_user_idx').on(t.userId, t.consentType), uniqueIndex('user_consents_active_uq').on(t.userId, t.consentType, t.policyVersion).where(sql`${t.revokedAt} IS NULL`)],
);

// Private verification records; restrict access to the owner and administrators.
export const userVerifications = pgTable(
  'user_verifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    studentIdEncrypted: text('student_id_encrypted').notNull(),
    studentIdHash: text('student_id_hash').notNull(),
    // Nullable so verification artifacts can be purged after review.
    proofObjectKey: text('proof_object_key'),
    scanStatus: scanStatusEnum('scan_status').notNull().default('pending'),
    status: verificationStatusEnum('status').notNull().default('pending'),
    reviewedBy: text('reviewed_by').references(() => user.id, { onDelete: 'set null' }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    rejectionReason: text('rejection_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('user_verifications_student_hash_uq').on(t.studentIdHash),
    uniqueIndex('user_verifications_user_uq').on(t.userId),
    index('user_verifications_user_status_idx').on(t.userId, t.status),
  ],
);

// Profiles & Subjects Catalog
export const subjects = pgTable(
  'subjects',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    description: text('description'),
    isActive: boolean('is_active').notNull().default(true),
    sortOrder: smallint('sort_order').notNull().default(0),
  },
  (t) => [uniqueIndex('subjects_slug_uq').on(t.slug)],
);

// Primary key matches auth user.id; email resides in the auth user table.
export const profiles = pgTable('profiles', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  displayName: text('display_name').notNull(),
  program: text('program').notNull(),
  yearLevel: yearLevelEnum('year_level').notNull(),
  bio: text('bio'),
  avatarObjectKey: text('avatar_object_key'),
  isActive: boolean('is_active').notNull().default(true),
  isVerifiedMember: boolean('is_verified_member').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const learnerProfiles = pgTable('learner_profiles', {
  userId: text('user_id')
    .primaryKey()
    .references(() => profiles.userId, { onDelete: 'cascade' }),
  learningGoals: text('learning_goals'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const learnerInterests = pgTable(
  'learner_interests',
  {
    learnerId: text('learner_id')
      .notNull()
      .references(() => learnerProfiles.userId, { onDelete: 'cascade' }),
    subjectId: uuid('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.learnerId, t.subjectId] })],
);

export const tutorProfiles = pgTable(
  'tutor_profiles',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => profiles.userId, { onDelete: 'cascade' }),
    headline: text('headline').notNull(),
    isVerifiedTutor: boolean('is_verified_tutor').notNull().default(false),
    isAcceptingBookings: boolean('is_accepting_bookings').notNull().default(true),
    isOnlineForInstant: boolean('is_online_for_instant').notNull().default(false),
    completedSessionsCount: integer('completed_sessions_count').notNull().default(0),
    completedMinutesTotal: integer('completed_minutes_total').notNull().default(0),
    avgRating: numeric('avg_rating', { precision: 3, scale: 2 }),
    reviewsCount: integer('reviews_count').notNull().default(0),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('tutor_profiles_sessions_nonneg', sql`${t.completedSessionsCount} >= 0`),
    check('tutor_profiles_minutes_nonneg', sql`${t.completedMinutesTotal} >= 0`),
    check(
      'tutor_profiles_rating_range',
      sql`${t.avgRating} IS NULL OR (${t.avgRating} >= 1 AND ${t.avgRating} <= 5)`,
    ),
    index('tutor_profiles_discovery_idx').on(t.isVerifiedTutor, t.isAcceptingBookings),
  ],
);

export const tutorSubjects = pgTable(
  'tutor_subjects',
  {
    tutorId: text('tutor_id')
      .notNull()
      .references(() => tutorProfiles.userId, { onDelete: 'cascade' }),
    subjectId: uuid('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.tutorId, t.subjectId] })],
);

// Private learner bookmarks; does not emit notifications or expose counts.
export const favoriteTutors = pgTable(
  'favorite_tutors',
  {
    learnerId: text('learner_id')
      .notNull()
      .references(() => profiles.userId, { onDelete: 'cascade' }),
    tutorId: text('tutor_id')
      .notNull()
      .references(() => tutorProfiles.userId, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.learnerId, t.tutorId] }),
    check('favorite_tutors_not_self', sql`${t.learnerId} <> ${t.tutorId}`),
  ],
);

// Availability & Tutoring Sessions
export const tutorWeeklyAvailability = pgTable(
  'tutor_weekly_availability',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tutorId: text('tutor_id')
      .notNull()
      .references(() => tutorProfiles.userId, { onDelete: 'cascade' }),
    // 0 = Sunday ... 6 = Saturday (Asia/Manila)
    dayOfWeek: smallint('day_of_week').notNull(),
    startTime: time('start_time').notNull(),
    endTime: time('end_time').notNull(),
    isActive: boolean('is_active').notNull().default(true),
  },
  (t) => [
    check('weekly_avail_dow_range', sql`${t.dayOfWeek} BETWEEN 0 AND 6`),
    check('weekly_avail_time_order', sql`${t.startTime} < ${t.endTime}`),
    uniqueIndex('weekly_avail_tutor_dow_uq').on(t.tutorId, t.dayOfWeek),
  ],
);

export const tutorAvailabilityOverrides = pgTable(
  'tutor_availability_overrides',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tutorId: text('tutor_id')
      .notNull()
      .references(() => tutorProfiles.userId, { onDelete: 'cascade' }),
    overrideDate: date('override_date').notNull(),
    isAvailable: boolean('is_available').notNull(),
    startTime: time('start_time'),
    endTime: time('end_time'),
    reason: text('reason'),
  },
  (t) => [
    check(
      'avail_override_time_valid',
      sql`${t.isAvailable} = false OR (${t.startTime} IS NOT NULL AND ${t.endTime} IS NOT NULL AND ${t.startTime} < ${t.endTime})`,
    ),
    uniqueIndex('avail_override_tutor_date_uq').on(t.tutorId, t.overrideDate),
  ],
);

export const tutoringSessions = pgTable(
  'tutoring_sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tutorId: text('tutor_id')
      .notNull()
      .references(() => profiles.userId, { onDelete: 'restrict' }),
    learnerId: text('learner_id')
      .notNull()
      .references(() => profiles.userId, { onDelete: 'restrict' }),
    subjectId: uuid('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'restrict' }),
    mode: sessionModeEnum('mode').notNull().default('scheduled'),
    status: sessionStatusEnum('status').notNull().default('requested'),
    topicTitle: text('topic_title').notNull(),
    problemDescription: text('problem_description').notNull(),
    problemAttachmentKey: text('problem_attachment_key'),
    scheduledStart: timestamp('scheduled_start', { withTimezone: true }).notNull(),
    scheduledEnd: timestamp('scheduled_end', { withTimezone: true }).notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    chatLockedAt: timestamp('chat_locked_at', { withTimezone: true }),
    allowObservers: boolean('allow_observers').notNull().default(false),
    livekitRoomName: text('livekit_room_name'),
    honorCodeAcceptedAt: timestamp('honor_code_accepted_at', { withTimezone: true }).notNull(),
    cancelReason: text('cancel_reason'),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('tutoring_sessions_not_self', sql`${t.tutorId} <> ${t.learnerId}`),
    check('tutoring_sessions_time_order', sql`${t.scheduledEnd} > ${t.scheduledStart}`),
    check(
      'tutoring_sessions_instant_no_observers',
      sql`${t.mode} <> 'instant' OR ${t.allowObservers} = false`,
    ),
    uniqueIndex('tutoring_sessions_room_uq').on(t.livekitRoomName),
    index('tutoring_sessions_tutor_time_idx').on(t.tutorId, t.scheduledStart, t.status),
    index('tutoring_sessions_learner_time_idx').on(t.learnerId, t.scheduledStart, t.status),
  ],
);

// Requires both learner and tutor approval timestamps before status can be approved.
export const sessionParticipants = pgTable(
  'session_participants',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => tutoringSessions.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.userId, { onDelete: 'cascade' }),
    role: participantRoleEnum('role').notNull().default('observer'),
    status: participantStatusEnum('status').notNull().default('pending'),
    learnerApprovedAt: timestamp('learner_approved_at', { withTimezone: true }),
    tutorApprovedAt: timestamp('tutor_approved_at', { withTimezone: true }),
    revokedBy: text('revoked_by').references(() => user.id, { onDelete: 'set null' }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    removalPending: boolean('removal_pending').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('session_participants_session_user_uq').on(t.sessionId, t.userId),
    check(
      'session_participants_dual_consent',
      sql`${t.status} <> 'approved' OR (${t.learnerApprovedAt} IS NOT NULL AND ${t.tutorApprovedAt} IS NOT NULL)`,
    ),
  ],
);

export const sessionMessages = pgTable(
  'session_messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => tutoringSessions.id, { onDelete: 'cascade' }),
    senderId: text('sender_id')
      .notNull()
      .references(() => profiles.userId, { onDelete: 'restrict' }),
    body: text('body').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('session_messages_session_created_idx').on(t.sessionId, t.createdAt)],
);

export const sessionAssets = pgTable(
  'session_assets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => tutoringSessions.id, { onDelete: 'cascade' }),
    uploadedBy: text('uploaded_by')
      .notNull()
      .references(() => profiles.userId, { onDelete: 'restrict' }),
    originalName: text('original_name').notNull(),
    storageObjectKey: text('storage_object_key').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),
    scanStatus: scanStatusEnum('scan_status').notNull().default('pending'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('session_assets_size_positive', sql`${t.sizeBytes} > 0`),
    index('session_assets_session_idx').on(t.sessionId),
  ],
);

export const sessionLogs = pgTable(
  'session_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => tutoringSessions.id, { onDelete: 'cascade' }),
    authorId: text('author_id')
      .notNull()
      .references(() => profiles.userId, { onDelete: 'restrict' }),
    authorRole: appRoleEnum('author_role').notNull(),
    topicsCovered: text('topics_covered').notNull(),
    accomplishments: text('accomplishments'),
    homework: text('homework'),
    nextSteps: text('next_steps'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('session_logs_session_author_uq').on(t.sessionId, t.authorId)],
);

export const whiteboardStates = pgTable('whiteboard_states', {
  sessionId: uuid('session_id')
    .primaryKey()
    .references(() => tutoringSessions.id, { onDelete: 'cascade' }),
  sceneData: jsonb('scene_data').notNull(),
  version: integer('version').notNull().default(1),
  updatedBy: text('updated_by')
    .notNull()
    .references(() => profiles.userId, { onDelete: 'restrict' }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// Session Reviews
export const sessionReviews = pgTable(
  'session_reviews',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => tutoringSessions.id, { onDelete: 'cascade' }),
    reviewerId: text('reviewer_id')
      .notNull()
      .references(() => profiles.userId, { onDelete: 'restrict' }),
    revieweeId: text('reviewee_id')
      .notNull()
      .references(() => profiles.userId, { onDelete: 'restrict' }),
    rating: smallint('rating').notNull(),
    comment: text('comment'),
    moderationStatus: moderationStatusEnum('moderation_status').notNull().default('approved'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('session_reviews_rating_range', sql`${t.rating} BETWEEN 1 AND 5`),
    check('session_reviews_not_self', sql`${t.reviewerId} <> ${t.revieweeId}`),
    uniqueIndex('session_reviews_session_reviewer_uq').on(t.sessionId, t.reviewerId),
    index('session_reviews_reviewee_idx').on(t.revieweeId, t.createdAt),
  ],
);

export const reviewTags = pgTable(
  'review_tags',
  {
    reviewId: uuid('review_id')
      .notNull()
      .references(() => sessionReviews.id, { onDelete: 'cascade' }),
    tag: text('tag').notNull(),
  },
  (t) => [primaryKey({ columns: [t.reviewId, t.tag] })],
);

// Resource Hub, Announcements & Notifications
export const resources = pgTable(
  'resources',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    uploaderId: text('uploader_id')
      .notNull()
      .references(() => profiles.userId, { onDelete: 'restrict' }),
    subjectId: uuid('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'restrict' }),
    title: text('title').notNull(),
    description: text('description'),
    originalFilename: text('original_filename').notNull(),
    storageObjectKey: text('storage_object_key').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),
    scanStatus: scanStatusEnum('scan_status').notNull().default('pending'),
    moderationStatus: moderationStatusEnum('moderation_status').notNull().default('pending'),
    reviewedBy: text('reviewed_by').references(() => user.id, { onDelete: 'set null' }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    downloadCount: integer('download_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('resources_size_positive', sql`${t.sizeBytes} > 0`),
    check('resources_downloads_nonneg', sql`${t.downloadCount} >= 0`),
    index('resources_subject_status_idx').on(t.subjectId, t.moderationStatus),
  ],
);

export const announcements = pgTable(
  'announcements',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    title: text('title').notNull(),
    content: text('content').notNull(),
    publishedBy: text('published_by').references(() => user.id, { onDelete: 'set null' }),
    isPinned: boolean('is_pinned').notNull().default(false),
    publishedAt: timestamp('published_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
  },
  (t) => [index('announcements_active_idx').on(t.expiresAt, t.publishedAt)],
);

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    recipientId: text('recipient_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    type: notificationTypeEnum('type').notNull(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    relatedEntityType: text('related_entity_type'),
    relatedEntityId: uuid('related_entity_id'),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('notifications_recipient_created_idx').on(t.recipientId, t.readAt, t.createdAt)],
);

// Subject Commons
export const studyPosts = pgTable(
  'study_posts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    subjectId: uuid('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'restrict' }),
    authorId: text('author_id')
      .notNull()
      .references(() => profiles.userId, { onDelete: 'restrict' }),
    postType: studyPostTypeEnum('post_type').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    // Foreign key to study_replies(id) is added in SQL migration to avoid circular TS inference.
    acceptedReplyId: uuid('accepted_reply_id'),
    honorCodeAcceptedAt: timestamp('honor_code_accepted_at', { withTimezone: true }).notNull(),
    moderationStatus: moderationStatusEnum('moderation_status').notNull().default('approved'),
    helpfulCount: integer('helpful_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('study_posts_helpful_nonneg', sql`${t.helpfulCount} >= 0`),
    index('study_posts_subject_status_idx').on(t.subjectId, t.moderationStatus, t.createdAt),
  ],
);

export const studyReplies = pgTable(
  'study_replies',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    postId: uuid('post_id')
      .notNull()
      .references(() => studyPosts.id, { onDelete: 'cascade' }),
    authorId: text('author_id')
      .notNull()
      .references(() => profiles.userId, { onDelete: 'restrict' }),
    body: text('body').notNull(),
    moderationStatus: moderationStatusEnum('moderation_status').notNull().default('approved'),
    helpfulCount: integer('helpful_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('study_replies_helpful_nonneg', sql`${t.helpfulCount} >= 0`),
    index('study_replies_post_created_idx').on(t.postId, t.createdAt),
  ],
);

export const studyPostVotes = pgTable(
  'study_post_votes',
  {
    postId: uuid('post_id')
      .notNull()
      .references(() => studyPosts.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.userId, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.postId, t.userId] })],
);

export const studyReplyVotes = pgTable(
  'study_reply_votes',
  {
    replyId: uuid('reply_id')
      .notNull()
      .references(() => studyReplies.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => profiles.userId, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.replyId, t.userId] })],
);

// Tutor Tips
export const tutorTipMethods = pgTable(
  'tutor_tip_methods',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tutorId: text('tutor_id')
      .notNull()
      .references(() => tutorProfiles.userId, { onDelete: 'cascade' }),
    provider: tipProviderEnum('provider').notNull(),
    displayLabel: text('display_label').notNull(),
    accountIdentifierEncrypted: text('account_identifier_encrypted'),
    // Private storage object key; serve via short-lived signed URLs only.
    qrObjectKey: text('qr_object_key'),
    isPrimary: boolean('is_primary').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('tutor_tip_methods_tutor_idx').on(t.tutorId, t.isActive)],
);

export const tutorTips = pgTable(
  'tutor_tips',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sessionId: uuid('session_id').references(() => tutoringSessions.id, { onDelete: 'set null' }),
    tutorId: text('tutor_id')
      .notNull()
      .references(() => profiles.userId, { onDelete: 'restrict' }),
    tipMethodId: uuid('tip_method_id').references(() => tutorTipMethods.id, {
      onDelete: 'set null',
    }),
    donorId: text('donor_id').references(() => user.id, { onDelete: 'set null' }),
    isAnonymous: boolean('is_anonymous').notNull().default(false),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    currency: text('currency').notNull().default('PHP'),
    referenceCode: text('reference_code'),
    proofObjectKey: text('proof_object_key'),
    status: tipStatusEnum('status').notNull().default('pending'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('tutor_tips_amount_positive', sql`${t.amount} > 0`),
    check('tutor_tips_not_self', sql`${t.donorId} IS NULL OR ${t.donorId} <> ${t.tutorId}`),
    index('tutor_tips_tutor_idx').on(t.tutorId, t.createdAt),
    index('tutor_tips_donor_idx').on(t.donorId, t.createdAt),
  ],
);

// Tutoring Hours Certificates
export const tutorCertificates = pgTable(
  'tutor_certificates',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    certificateCode: text('certificate_code').notNull(),
    tutorId: text('tutor_id')
      .notNull()
      .references(() => tutorProfiles.userId, { onDelete: 'restrict' }),
    totalCompletedSessions: integer('total_completed_sessions').notNull(),
    totalCompletedMinutes: integer('total_completed_minutes').notNull(),
    periodStart: date('period_start').notNull(),
    periodEnd: date('period_end').notNull(),
    pdfObjectKey: text('pdf_object_key').notNull(),
    issuedAt: timestamp('issued_at', { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (t) => [
    uniqueIndex('tutor_certificates_code_uq').on(t.certificateCode),
    check('tutor_certificates_period_valid', sql`${t.periodEnd} >= ${t.periodStart}`),
    check('tutor_certificates_sessions_pos', sql`${t.totalCompletedSessions} >= 0`),
    check('tutor_certificates_minutes_pos', sql`${t.totalCompletedMinutes} >= 0`),
  ],
);

// Safety, Moderation & Audit Logs
export const userBlocks = pgTable(
  'user_blocks',
  {
    blockerId: text('blocker_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    blockedId: text('blocked_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.blockerId, t.blockedId] }),
    check('user_blocks_not_self', sql`${t.blockerId} <> ${t.blockedId}`),
  ],
);

export const contentReports = pgTable(
  'content_reports',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    reporterId: text('reporter_id').references(() => user.id, { onDelete: 'set null' }),
    targetType: reportTargetTypeEnum('target_type').notNull(),
    targetId: text('target_id').notNull(),
    category: reportCategoryEnum('category').notNull(),
    details: text('details'),
    // Snapshot captured only when a report is submitted.
    evidenceSnapshot: jsonb('evidence_snapshot'),
    status: reportStatusEnum('status').notNull().default('open'),
    reviewedBy: text('reviewed_by').references(() => user.id, { onDelete: 'set null' }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    resolutionNote: text('resolution_note'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('content_reports_status_created_idx').on(t.status, t.createdAt)],
);

export const moderationStrikes = pgTable(
  'moderation_strikes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'restrict' }),
    reportId: uuid('report_id').references(() => contentReports.id, { onDelete: 'set null' }),
    level: strikeLevelEnum('level').notNull(),
    reason: text('reason').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    issuedBy: text('issued_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('moderation_strikes_user_idx').on(t.userId, t.expiresAt)],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    actorId: text('actor_id').references(() => user.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    // Redacted metadata; exclude credentials, tokens, and PII.
    metadata: jsonb('metadata').notNull().default({}),
    correlationId: text('correlation_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('audit_logs_entity_idx').on(t.entityType, t.entityId, t.createdAt),
    index('audit_logs_actor_idx').on(t.actorId, t.createdAt),
  ],
);