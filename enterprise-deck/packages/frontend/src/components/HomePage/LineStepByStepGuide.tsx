import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react';
import { useState } from 'react';

import lineFollowStep1Img from '../../assets/guide-steps/line-follow-step-1-redacted.png';
import lineFollowStep2Img from '../../assets/guide-steps/line-follow-step-2.png';
import lineFollowStep3Img from '../../assets/guide-steps/line-follow-step-3.jpg';
import lineFollowStep4Img from '../../assets/guide-steps/line-follow-step-4.png';
import lineFollowStep5Img from '../../assets/guide-steps/line-follow-step-5.png';
import lineFollowStep6Img from '../../assets/guide-steps/line-follow-step-6.png';
import lineFollowStep7Img from '../../assets/guide-steps/line-follow-step-7.png';
import { ImagePreviewModal } from '../RichTextEditor/ImageAttachment/ImagePreviewModal';
import { LineGuideScreenshotButton } from './LineGuideScreenshot';

export function LineStepByStepGuide() {
  useLingui();
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const guideLabel = t`View Messaging API setup guide`;
  const images = [
    {
      id: 'line-setup-step-1',
      name: t`LINE setup step 1: Create a new provider`,
      objectUrl: lineFollowStep1Img,
    },
    {
      id: 'line-setup-step-2',
      name: t`LINE setup step 2: Create a Messaging API channel`,
      objectUrl: lineFollowStep2Img,
    },
    {
      id: 'line-setup-step-3',
      name: t`LINE setup step 3: Finish creating the LINE official account`,
      objectUrl: lineFollowStep3Img,
    },
    {
      id: 'line-setup-step-4',
      name: t`LINE setup step 4: Enable Messaging API in LINE Official Account Manager`,
      objectUrl: lineFollowStep4Img,
    },
    {
      id: 'line-setup-step-5',
      name: t`LINE setup step 5: Open the Messaging API channel`,
      objectUrl: lineFollowStep5Img,
    },
    {
      id: 'line-setup-step-6',
      name: t`LINE setup step 6: Open the channel’s Messaging API settings`,
      objectUrl: lineFollowStep6Img,
    },
    {
      id: 'line-setup-step-7',
      name: t`LINE setup step 7: Issue a long-lived channel access token`,
      objectUrl: lineFollowStep7Img,
    },
  ];

  return (
    <>
      <LineGuideScreenshotButton
        ariaLabel={guideLabel}
        label={guideLabel}
        onPress={() => setIsPreviewOpen(true)}
      />

      {isPreviewOpen ? (
        <ImagePreviewModal
          isOpen
          onClose={() => setIsPreviewOpen(false)}
          images={images}
          initialImageId='line-setup-step-1'
        />
      ) : null}
    </>
  );
}
