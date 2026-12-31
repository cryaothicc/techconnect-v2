export type ProfileVisualPrefs = {
  username: string;
  avatarDataUrl: string | null;
};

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
