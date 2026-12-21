import React, { useEffect, useRef } from 'react';
import { Eye, Sparkles } from 'lucide-react';
import { FIRST_RUN_COPY, PROMISE_SENTENCE_FA } from '../../../shared/engine/firstRun';
import { SeasonTrail } from '../../shared/components/scene/SeasonTrail';
import { FREE_SEASON_DAYS } from '../../../shared/offer/entitlement';
import { toPersianDigits } from '../../../shared/utils/numberUtils';

/** PRD بخش ۲ + ADR-040: the first season is free; said once, under the action it is about. */
const FREE_NOTE = `فصل اول ${toPersianDigits(FREE_SEASON_DAYS)} روزه و رایگان است، بدون کارت بانکی.`;

import { Button } from '../../design-system';
export interface OnboardingWelcomeViewProps {
  /** «اول نمونه را ببین» only when a sample exists to look at. */
  canViewSample: boolean;
  onStart: () => void;
  onViewSample: () => void;
}

/**
 * First-run promise screen (ADR-027 §1, owner decision T1): one sentence, two actions.
 * Full-height page, not a dialog: it has no close and Escape does nothing here.
 * Signature moment (ADR-039 §8, «پیش از سپیده»): the same ridge and trail as «مسیر», nothing walked
 * yet and the sun still under the ridge. Decorative; the sentence carries the meaning.
 */
export const OnboardingWelcomeView: React.FC<OnboardingWelcomeViewProps> = ({
  canViewSample,
  onStart,
  onViewSample,
}) => {
  const startRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    startRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <main
      id="first-run-promise-screen"
      aria-labelledby="first-run-promise-sentence"
      className="fixed inset-0 layer-dialog surface-z0 text-role-primary overflow-y-auto overscroll-contain flex items-center justify-center px-5 py-10 pt-safe"
      dir="rtl"
    >
      <div className="w-full max-w-md text-center space-y-8 animate-in fade-in motion-reduce:animate-none duration-300">
        <div className="ds-promise-scene" aria-hidden="true">
          <SeasonTrail moment="predawn" surface="page" />
        </div>
        <p className="text-sm font-bold text-role-secondary">بوشیدو</p>
        <h1
          id="first-run-promise-sentence"
          className="text-2xl font-bold text-role-primary leading-relaxed [unicode-bidi:plaintext]"
        >
          {PROMISE_SENTENCE_FA}
        </h1>
        <div className="flex flex-col gap-3">
          <Button variant="primary"
            ref={startRef}
            id="first-run-promise-start-btn"
            type="button"
            onClick={onStart}
            className="w-full"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>{FIRST_RUN_COPY.start}</span>
          </Button>
          {canViewSample ? (
            <Button variant="secondary"
              id="first-run-promise-sample-btn"
              type="button"
              onClick={onViewSample}
              className="w-full"
            >
              <Eye className="w-4 h-4" aria-hidden="true" />
              <span>{FIRST_RUN_COPY.viewSample}</span>
            </Button>
          ) : null}
          <p className="text-sm text-role-secondary leading-relaxed" id="first-run-free-note">
            {FREE_NOTE}
          </p>
        </div>
      </div>
    </main>
  );
};

export default OnboardingWelcomeView;
