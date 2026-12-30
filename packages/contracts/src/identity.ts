export type PublicProfile = {
  userId: string;
  displayName: string;
  program: string;
  yearLevel: '1' | '2' | '3' | '4' | 'alumni';
  bio: string | null;
};
export type ProfileUpdate = Omit<PublicProfile, 'userId'>;
export type IdentityRole = 'learner' | 'tutor' | 'admin';
export type IdentityMe = {
  userId: string;
  roles: IdentityRole[];
  profile: PublicProfile | null;
};
export type IdentityPolicy = {
  version: string;
  privacyUrl: string;
  termsUrl: string;
};
export type VerificationSummary = {
  canResubmit?: boolean;
  id: string;
  status: 'pending' | 'approved' | 'rejected' | 'purged';
};
export type ReviewSummary = VerificationSummary & { userId: string };
export type ReviewDetail = ReviewSummary & {
  studentId: string;
  proofUrl: string | null;
};
