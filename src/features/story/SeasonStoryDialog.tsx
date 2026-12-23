import React, { useEffect, useState } from 'react';
import { Download, ImageIcon, Share2 } from 'lucide-react';
import type { SeasonStoryModel } from '../../../shared/engine/seasonStory';
import { Dialog } from '../../shared/components/overlay/Dialog';
import { Button, DialogActions, DialogBody, DialogHeader, Spinner } from '../../design-system';
import { importWithRetry } from '../../shared/pwa/chunkRecovery';
import { downloadBlob } from '../../shared/utils/downloadBlob';
import { trackProductEvent } from '../../shared/analytics';
import { toPersianDigits } from '../../../shared/utils/numberUtils';

export interface SeasonStoryDialogProps {
  open: boolean;
  model: SeasonStoryModel | null;
  fileName: string;
  /** «کارت فصل», or «کارت ماه» from the month review. */
  titleFa?: string;
  onClose: () => void;
}

type State = { kind: 'idle' } | { kind: 'busy' } | { kind: 'ready'; blob: Blob; url: string } | { kind: 'failed' };

function canShareFile(file: File): boolean {
  try {
    return typeof navigator !== 'undefined' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

/**
 * «کارت فصل» (PRD 4.1; ADR-039 §8 signature moment «اشتراک»): a 9:16 picture of the season,
 * drawn on this device. Saving and sharing are the user's own acts; nothing is uploaded.
 * The picture never holds notes, autopsies, goals or who the user is (seasonStory.ts).
 */
export const SeasonStoryDialog: React.FC<SeasonStoryDialogProps> = ({ open, model, fileName, titleFa = 'کارت فصل', onClose }) => {
  const [state, setState] = useState<State>({ kind: 'idle' });

  useEffect(() => {
    if (!open || !model) return;
    let cancelled = false;
    let url: string | null = null;
    setState({ kind: 'busy' });
    importWithRetry(() => import('./renderSeasonStory'))
      .then(({ renderSeasonStory }) => renderSeasonStory(model))
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setState({ kind: 'ready', blob, url });
      })
      .catch(() => {
        if (!cancelled) setState({ kind: 'failed' });
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [open, model]);

  const file = state.kind === 'ready' ? new File([state.blob], fileName, { type: 'image/png' }) : null;
  const shareable = file ? canShareFile(file) : false;

  const save = () => {
    if (state.kind !== 'ready') return;
    // Its own URL: closing the dialog revokes the preview's, which would cut a slow save short.
    downloadBlob(state.blob, fileName);
    trackProductEvent({ name: 'season_story_saved', props: { via: 'download' } });
  };

  const share = async () => {
    if (!file) return;
    try {
      await navigator.share({ files: [file] });
      trackProductEvent({ name: 'season_story_saved', props: { via: 'share' } });
    } catch {
      // The user closed the share sheet; nothing to do.
    }
  };

  return (
    <Dialog open={open} onClose={onClose} size="md" titleId="season-story-title" descriptionId="season-story-desc">
      <div className="flex flex-col min-h-0 flex-1" dir="rtl">
        <DialogHeader
          titleId="season-story-title"
          title={titleFa}
          icon={<ImageIcon aria-hidden="true" />}
          descriptionId="season-story-desc"
          description="روی همین دستگاه ساخته می‌شود؛ یادداشت‌ها و اهداف در آن نیستند."
        />
        <DialogBody className="overflow-y-auto overscroll-contain">
          {state.kind === 'ready' ? (
            <img
              src={state.url}
              alt={model ? `${titleFa} «${model.title}»: ${toPersianDigits(model.adherencePercent ?? 0)}٪ ${model.rateLabelFa}` : titleFa}
              className="ds-story-preview"
              id="season-story-preview"
            />
          ) : state.kind === 'failed' ? (
            <p className="text-sm text-role-secondary leading-relaxed" role="alert">
              تصویر ساخته نشد؛ این پنجره را ببند و چند لحظهٔ دیگر دوباره امتحان کن.
            </p>
          ) : (
            <div className="ds-story-preview ds-story-preview--pending" aria-busy="true">
              <Spinner label="در حال ساختن کارت" />
            </div>
          )}
        </DialogBody>
        <DialogActions>
          {shareable ? (
            <Button variant="primary" type="button" id="season-story-share-btn" onClick={share}>
              <Share2 aria-hidden="true" />
              <span>اشتراک</span>
            </Button>
          ) : null}
          <Button
            variant={shareable ? 'secondary' : 'primary'}
            type="button"
            id="season-story-save-btn"
            onClick={save}
            disabled={state.kind !== 'ready'}
          >
            <Download aria-hidden="true" />
            <span>ذخیرهٔ تصویر</span>
          </Button>
          <Button variant="ghost" type="button" onClick={onClose}>
            بستن
          </Button>
        </DialogActions>
      </div>
    </Dialog>
  );
};
