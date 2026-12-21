import type React from 'react';
import { BookOpen, Dumbbell, MoonStar, NotebookPen } from 'lucide-react';
import type { HabitKey } from '../../../../shared/types';

/** One icon per pillar, everywhere a pillar is shown (Battlefield tiles, yesterday card, «مسیر»). */
export const PILLAR_ICONS: Record<HabitKey, React.ReactNode> = {
  wakeUp: <MoonStar />,
  workout: <Dumbbell />,
  study: <BookOpen />,
  journal: <NotebookPen />,
};
