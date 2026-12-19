import { type Ref, useEffect, useState } from 'react';

import inviteFriendsGiftAnimated from '@/assets/invite-friends-gift-animated.webp';
import inviteFriendsGiftStatic from '@/assets/invite-friends-gift.png';

const FULL_ANIMATION_DURATION_MS = 2_100;
const FULL_ANIMATION_PLAY_COUNT = 2;

type GiftPhase = 'full' | 'ambient';

interface InviteFriendsGiftProps {
  containerRef?: Ref<HTMLDivElement>;
  isPlaybackEnabled: boolean;
}

export function InviteFriendsGift({ containerRef, isPlaybackEnabled }: InviteFriendsGiftProps) {
  const [phase, setPhase] = useState<GiftPhase>('full');
  const [loaded, setLoaded] = useState(false);
  const [pageVisible, setPageVisible] = useState(document.visibilityState === 'visible');
  const [reducedMotion, setReducedMotion] = useState(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const playing = isPlaybackEnabled && pageVisible && !reducedMotion;

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updateMotion = () => setReducedMotion(media.matches);
    const updateVisibility = () => setPageVisible(document.visibilityState === 'visible');
    updateMotion();
    updateVisibility();
    media.addEventListener('change', updateMotion);
    document.addEventListener('visibilitychange', updateVisibility);
    return () => {
      media.removeEventListener('change', updateMotion);
      document.removeEventListener('visibilitychange', updateVisibility);
    };
  }, []);

  useEffect(() => {
    if (!playing) {
      setLoaded(false);
      return;
    }
    if (phase === 'ambient' || !loaded) return;

    // The WebP loops itself. Hidden playback is discarded and restarts when visible.
    const timer = window.setTimeout(
      () => setPhase('ambient'),
      FULL_ANIMATION_DURATION_MS * FULL_ANIMATION_PLAY_COUNT,
    );

    return () => window.clearTimeout(timer);
  }, [loaded, phase, playing]);

  return (
    <div
      ref={containerRef}
      className={`invite-friends-card__gift ${playing && phase === 'ambient' ? 'invite-friends-card__gift--ambient' : ''}`}
    >
      <img
        src={inviteFriendsGiftStatic}
        alt=''
        className='invite-friends-card__gift-image'
        draggable={false}
      />
      {playing && phase === 'full' ? (
        <img
          src={inviteFriendsGiftAnimated}
          alt=''
          className='invite-friends-card__gift-image invite-friends-card__gift-image--animated'
          draggable={false}
          onLoad={() => setLoaded(true)}
        />
      ) : null}
    </div>
  );
}
