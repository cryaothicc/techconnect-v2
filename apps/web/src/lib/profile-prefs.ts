export type ProfileVisualPrefs = {
  username: string;
  avatarDataUrl: string | null;
  hideDisplayName?: boolean;
};

export type ProfileInitialInput = {
  profile?: {
    displayName?: string | null;
    name?: string | null;
    username?: string | null;
    hideDisplayName?: boolean;
  } | null;
  session?: {
    user?: {
      name?: string | null;
      email?: string | null;
    } | null;
  } | null;
};

export function resolveProfileIdentity({
  profile,
  session,
}: ProfileInitialInput): {
  displayName: string;
  handle: string | null;
  showHandle: boolean;
  initial: string;
} {
  const cleanHandle = profile?.username?.trim().replace(/^@+/, '') || '';
  const handle = cleanHandle ? `@${cleanHandle}` : null;
  const emailPrefix = session?.user?.email?.split('@')[0]?.trim() || '';
  const explicitName = profile?.hideDisplayName
    ? ''
    : profile?.displayName?.trim() || '';
  const displayName =
    explicitName ||
    (profile?.hideDisplayName && handle ? handle : '') ||
    session?.user?.name?.trim() ||
    handle ||
    emailPrefix ||
    'Student';
  const initial = displayName.replace(/^@/, '').charAt(0).toUpperCase() || '?';
  const showHandle = Boolean(
    handle &&
      handle.toLowerCase() !== displayName.toLowerCase() &&
      cleanHandle.toLowerCase() !== displayName.toLowerCase(),
  );
  return { displayName, handle, showHandle, initial };
}

export function getProfileInitial(input: ProfileInitialInput): string {
  return resolveProfileIdentity(input).initial;
}

export function getProfileDisplayName(input: ProfileInitialInput): string {
  return resolveProfileIdentity(input).displayName;
}

const STORAGE_PREFIX = 'tc_profile_prefs:';
export const PROFILE_PREFS_EVENT = 'tc-profile-updated';

export function readProfilePrefs(userId?: string | null): ProfileVisualPrefs {
  if (!userId || typeof window === 'undefined') {
    return { username: '', avatarDataUrl: null };
  }
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
    if (!raw) return { username: '', avatarDataUrl: null };
    const parsed = JSON.parse(raw) as Partial<ProfileVisualPrefs>;
    return {
      username: typeof parsed.username === 'string' ? parsed.username : '',
      avatarDataUrl:
        typeof parsed.avatarDataUrl === 'string' ? parsed.avatarDataUrl : null,
      hideDisplayName: parsed.hideDisplayName === true,
    };
  } catch {
    return { username: '', avatarDataUrl: null };
  }
}

export function saveProfilePrefs(userId: string, prefs: ProfileVisualPrefs) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${STORAGE_PREFIX}${userId}`,
      JSON.stringify(prefs),
    );
  } catch {
    // Ignore storage quota errors
  }
  window.dispatchEvent(new CustomEvent(PROFILE_PREFS_EVENT));
}

export function emitProfileUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(PROFILE_PREFS_EVENT));
  }
}
