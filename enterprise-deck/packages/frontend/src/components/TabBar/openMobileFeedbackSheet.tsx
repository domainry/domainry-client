import { t } from '@lingui/core/macro';

import { bottomSheetService } from '@/components/BottomSheet/bottomSheetService';

import { FeedbackSessionBody } from './FeedbackSessionBody';

interface OpenMobileFeedbackSheetOptions {
  onClose?: () => void;
}

export function openMobileFeedbackSheet(options: OpenMobileFeedbackSheetOptions = {}): void {
  const sheet = bottomSheetService.show({
    title: t`Feedback`,
    content: <FeedbackSessionBody hideHeader onClose={() => sheet.close()} />,
    onClose: options.onClose,
  });
}

export function closeMobileFeedbackSheet(): void {
  bottomSheetService.close();
}
