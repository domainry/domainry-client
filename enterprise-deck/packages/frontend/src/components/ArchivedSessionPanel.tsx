import { Trans } from '@lingui/react/macro';
import { UnarchiveIcon } from '@verdent/design/icons';
import { Button } from '@verdent/design/v2';

interface ArchivedSessionPanelProps {
  onUnarchive: () => void;
}

/**
 * Replacement for the chatbox when a session is archived.
 * Shows a divider, explanation text, and an Unarchive button.
 * Background is transparent — inherits from the parent container.
 */
export const ArchivedSessionPanel = ({ onUnarchive }: ArchivedSessionPanelProps) => (
  <div className='flex flex-col items-center gap-[10px] py-4 border-t border-black-clear-6-v2'>
    <p className='text-sm leading-[22px] text-black-clear-65-v2 text-center'>
      <Trans>
        This conversation has been archived. To continue, please unarchive it first.
      </Trans>
    </p>
    <Button
      variant='primary'
      size={32}
      startContent={<UnarchiveIcon />}
      onPress={onUnarchive}
    >
      <Trans>Unarchive</Trans>
    </Button>
  </div>
);
