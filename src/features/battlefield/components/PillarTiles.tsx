import type React from 'react';
import { BookOpen, Dumbbell, MoonStar, NotebookPen } from 'lucide-react';
import type { DailyLog, HabitKey } from '../../../../shared/types';
import { FOUNDATION_HABITS } from '../../../../shared/engine/bushidoCalculations';
import { CheckTile, CheckTileGroup } from '../../../design-system';

/** One icon per pillar, everywhere a pillar is shown as a tile (Battlefield, yesterday card). */
export const PILLAR_ICONS: Record<HabitKey, React.ReactNode> = {
  wakeUp: <MoonStar />,
  workout: <Dumbbell />,
  study: <BookOpen />,
  journal: <NotebookPen />,
};

export interface PillarTilesProps {
  log: Pick<DailyLog, HabitKey>;
  /** Locked = the day cannot take facts now (DS disabled). */
  locked: boolean;
  /** Read-only preview (sample): full legibility, no action. */
  readOnly?: boolean;
  onToggle: (key: HabitKey) => void;
  /** Prefix for stable ids (tests, deep links). */
  idPrefix: string;
  /** Names the group for assistive tech when there is no visible heading nearby. */
  'aria-label'?: string;
  'aria-labelledby'?: string;
}

/** The four pillars as check tiles (ADR-039 «کاشی تیک‌خوردنی»): one form on every screen. */
export function PillarTiles({ log, locked, readOnly = false, onToggle, idPrefix, ...aria }: PillarTilesProps) {
  return (
    <CheckTileGroup role="group" {...aria}>
      {FOUNDATION_HABITS.map((habit) => (
        <CheckTile
          key={habit.key}
          id={`${idPrefix}-${habit.key}`}
          icon={PILLAR_ICONS[habit.key]}
          label={habit.titleFa}
          title={habit.subtitleFa}
          checked={Boolean(log[habit.key])}
          disabled={locked && !readOnly}
          readOnly={readOnly}
          onClick={() => onToggle(habit.key)}
        />
      ))}
    </CheckTileGroup>
  );
}
