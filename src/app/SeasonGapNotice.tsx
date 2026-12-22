import React from 'react';
import { Pause } from 'lucide-react';
import { PASS_PAUSE_MAX_DAYS } from '../../shared/offer/entitlement';
import { toPersianDigits } from '../../shared/utils/numberUtils';
import { Button } from '../design-system';
import type { PassPauseOffer } from './passPauseOffer';

export interface SeasonGapNoticeProps {
  offer: Exclude<PassPauseOffer, 'none'>;
  busy: boolean;
  onPause: () => void;
}

/** One calm line under «شروع فصل» between two seasons (ADR-042 §5); never a dialog. */
export const SeasonGapNotice: React.FC<SeasonGapNoticeProps> = ({ offer, busy, onPause }) => (
  <div id="season-gap-notice" data-offer={offer} className="space-y-2" dir="rtl">
    <p className="text-sm text-role-secondary leading-relaxed text-start">
      {offer === 'paused'
        ? 'گذرنامه در مکث است؛ با شروع فصل بعد ادامه می‌یابد.'
        : `گذرنامه‌ات تا شروع فصل بعد می‌تواند مکث کند، تا ${toPersianDigits(PASS_PAUSE_MAX_DAYS)} روز.`}
    </p>
    {offer === 'available' ? (
      <Button variant="secondary" fullWidth type="button" id="season-gap-pause-btn" disabled={busy} onClick={onPause}>
        <Pause aria-hidden="true" />
        <span>مکث گذرنامه</span>
      </Button>
    ) : null}
  </div>
);
