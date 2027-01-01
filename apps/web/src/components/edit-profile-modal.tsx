import type { IdentityMe } from '@techconnect/contracts';
import { EditProfileForm } from './edit-profile-form';
import { Button } from './ui/button';
import { Modal } from './ui/modal';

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
  const userId = me?.userId ?? '';

  return (
    <Modal
      open={open && Boolean(userId)}
      onClose={onClose}
      title="Edit Profile"
      subtitle="Update your avatar, display name, handle, program, and bio."
      maxWidthClass="max-w-lg"
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button type="button" size="sm" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="sm" form="edit-profile-modal-form">
            Save changes
          </Button>
        </div>
      }
    >
      <EditProfileForm
        me={me}
        fallbackName={fallbackName}
        formId="edit-profile-modal-form"
        active={open}
        onSaved={() => {
          onSaved?.();
          onClose();
        }}
      />
    </Modal>
  );
}
