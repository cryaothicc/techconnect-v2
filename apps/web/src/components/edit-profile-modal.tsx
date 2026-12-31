import { UploadSimpleIcon } from '@phosphor-icons/react';
import { Link } from '@tanstack/react-router';
import type { IdentityMe, ProfileUpdate } from '@techconnect/contracts';
import { type ChangeEvent, type FormEvent, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { initials, read } from '../lib/marketplace-ui';
import {
  emitProfileUpdated,
  readProfilePrefs,
  saveProfilePrefs,
} from '../lib/profile-prefs';
import { Button } from './ui/button';
import { Modal } from './ui/modal';
import { SelectMenu } from './ui/select-menu';
import { useToast } from './ui/toast';

export function EditProfileModal({
  open,
  onClose,
  me,
  fallbackName,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  me: IdentityMe | null;
  fallbackName?: string;
  onSaved?: () => void;
}) {
  const toast = useToast();
  const userId = me?.userId ?? '';
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [program, setProgram] = useState('SLSU CIT');
  const [yearLevel, setYearLevel] = useState<ProfileUpdate['yearLevel']>('2');
  const [bio, setBio] = useState('');
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [needsConsent, setNeedsConsent] = useState(false);

  useEffect(() => {
    if (!open || !userId) return;
    const prefs = readProfilePrefs(userId);
    setDisplayName(me?.profile?.displayName ?? fallbackName ?? '');
    setUsername(prefs.username);
    setProgram(me?.profile?.program ?? 'SLSU CIT');
    setYearLevel(me?.profile?.yearLevel ?? '2');
    setBio(me?.profile?.bio ?? '');
    setAvatarDataUrl(prefs.avatarDataUrl);
    setNeedsConsent(false);
  }, [open, userId, me, fallbackName]);

  function onAvatarFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 1024 * 1024) {
      toast.warning('Avatar image must be under 1 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatarDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId) return;
    setBusy(true);
    setNeedsConsent(false);

    const trimmedUsername = username
      .trim()
      .replace(/^@+/, '')
      .replace(/[^a-zA-Z0-9._-]/g, '');

    saveProfilePrefs(userId, {
      username: trimmedUsername,
      avatarDataUrl,
    });

    const json: ProfileUpdate = {
      displayName: displayName.trim(),
      program: program.trim(),
      yearLevel,
      bio: bio.trim() || null,
    };

    try {
      const response = await api.api.identity.profiles[':id'].$put({
        param: { id: userId },
        json,
      });
      if (!response.ok) {
        if (response.status === 403) {
          setNeedsConsent(true);
          toast.warning(
            'Accept required privacy and honor-code consent before saving.',
          );
          return;
        }
        throw new Error('Could not save profile.');
      }
      await read(response);
      emitProfileUpdated();
      toast.success('Profile updated.');
      onSaved?.();
      onClose();
    } catch {
      toast.error(
        'Could not save profile changes. Avoid phone numbers, emails, or student ID numbers in public fields.',
      );
    } finally {
      setBusy(false);
    }
  }

  const monogram = initials(displayName || fallbackName || 'CIT');

  return (
    <Modal
      open={open && Boolean(userId)}
      onClose={onClose}
      title="Edit Profile"
      subtitle="Update your campus display name, handle, avatar, and bio."
      maxWidthClass="max-w-lg"
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            form="edit-profile-modal-form"
            disabled={busy}
          >
            {busy ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      }
    >
      <form
        id="edit-profile-modal-form"
        onSubmit={onSubmit}
        className="grid gap-4"
      >
        <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-[var(--tc-subtle)] p-4">
          {avatarDataUrl ? (
            <img
              src={avatarDataUrl}
              alt="Profile avatar preview"
              className="h-14 w-14 shrink-0 rounded-2xl border border-[var(--tc-border)] object-cover"
            />
          ) : (
            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border border-[var(--tc-border)] bg-[var(--accent-soft)] text-base font-bold text-[var(--accent-ink)]">
              {monogram}
            </div>
          )}
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-xs font-semibold text-[var(--tc-ink)]">
              Profile avatar
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--tc-border)] bg-[var(--tc-surface)] px-3 text-xs font-medium text-[var(--tc-ink)] transition-colors hover:border-[var(--accent)]/40">
                <UploadSimpleIcon className="h-3.5 w-3.5" weight="regular" />
                <span>Upload photo</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={onAvatarFile}
                  className="sr-only"
                />
              </label>
              {avatarDataUrl && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setAvatarDataUrl(null)}
                >
                  Reset monogram
                </Button>
              )}
            </div>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-xs font-semibold text-[var(--tc-muted)]">
            Display name
            <input
              name="displayName"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              minLength={2}
              maxLength={80}
              required
              className="h-10 rounded-xl px-3.5 text-sm"
            />
          </label>
          <label className="grid gap-1 text-xs font-semibold text-[var(--tc-muted)]">
            Username
            <input
              name="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              maxLength={32}
              placeholder="e.g. ada.cit"
              className="h-10 rounded-xl px-3.5 text-sm"
            />
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-xs font-semibold text-[var(--tc-muted)]">
            Program / Track
            <input
              name="program"
              value={program}
              onChange={(e) => setProgram(e.target.value)}
              minLength={2}
              maxLength={80}
              required
              className="h-10 rounded-xl px-3.5 text-sm"
            />
          </label>
          <SelectMenu
            label="Year level"
            value={yearLevel}
            onValueChange={(next) =>
              setYearLevel(next as ProfileUpdate['yearLevel'])
            }
            options={[
              { value: '1', label: 'Year 1' },
              { value: '2', label: 'Year 2' },
              { value: '3', label: 'Year 3' },
              { value: '4', label: 'Year 4' },
              { value: 'alumni', label: 'Alumni' },
            ]}
          />
        </div>

        <label className="grid gap-1 text-xs font-semibold text-[var(--tc-muted)]">
          Bio (private to your account)
          <textarea
            name="bio"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            rows={3}
            maxLength={500}
            placeholder="Share your study focus or preferred subjects..."
            className="rounded-2xl px-3.5 py-2.5 text-sm"
          />
        </label>

        {needsConsent && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--tc-border)] bg-[var(--tc-subtle)] px-3.5 py-2.5 text-xs text-[var(--tc-muted)]">
            <span>
              Accept privacy &amp; honor-code consent to save profile changes.
            </span>
            <Link
              to="/identity"
              onClick={onClose}
              className="font-semibold text-[var(--accent-ink)] underline"
            >
              Open consent
            </Link>
          </div>
        )}
      </form>
    </Modal>
  );
}
