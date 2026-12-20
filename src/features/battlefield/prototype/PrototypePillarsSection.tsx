import React from 'react';
import { BookOpen, Check, Dumbbell, Moon, PenTool, Swords } from 'lucide-react';
import { InfoTip } from '../../../shared/components/feedback/InfoTip';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';
import { FOUR_PILLARS, type PillarKey } from './prototypeData';

const PILLAR_ICONS: Record<PillarKey, React.ReactNode> = {
  sleep: <Moon className="w-5 h-5" aria-hidden="true" />,
  workout: <Dumbbell className="w-5 h-5" aria-hidden="true" />,
  study: <BookOpen className="w-5 h-5" aria-hidden="true" />,
  journal: <PenTool className="w-5 h-5" aria-hidden="true" />,
};

export interface PrototypePillarsSectionProps {
  pillars: Record<PillarKey, boolean>;
  pillarsDoneCount: number;
  isLocked?: boolean;
  onTogglePillar: (key: PillarKey) => void;
}

export const PrototypePillarsSection: React.FC<PrototypePillarsSectionProps> = ({
  pillars,
  pillarsDoneCount,
  isLocked = false,
  onTogglePillar,
}) => {
  return (
    <section id="prototype-pillars-section" aria-labelledby="prototype-pillars-heading" className="space-y-3">
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="inline-flex items-center gap-2 min-w-0">
          <Swords className="w-4 h-4 text-role-secondary shrink-0" aria-hidden="true" />
          <h2 id="prototype-pillars-heading" className="font-bold text-sm text-role-primary leading-none">
            چهار پایهٔ روزانه
          </h2>
          <InfoTip label="دربارهٔ چهار پایهٔ روزانه">
            تکمیل هر ۴ پایهٔ ثابت روز را به «روز استاندارد» می‌رساند و زنجیرهٔ فصل را حفظ می‌کند.
          </InfoTip>
        </div>

        <span className="text-xs text-role-muted font-mono font-semibold whitespace-nowrap select-none pointer-events-none">
          {toPersianDigits(pillarsDoneCount)} از {toPersianDigits(FOUR_PILLARS.length)}
        </span>
      </div>

      <div id="prototype-pillars-grid" className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 w-full">
        {FOUR_PILLARS.map((pillar) => {
          const isChecked = pillars[pillar.key];
          return (
            <button
              key={pillar.key}
              id={`prototype-pillar-card-${pillar.key}`}
              type="button"
              disabled={isLocked}
              aria-pressed={isChecked}
              onClick={() => onTogglePillar(pillar.key)}
              className={`entity-card-habit w-full min-h-11 p-3 sm:p-4 text-start flex items-center justify-between gap-3 group focus-ring-tactical ${
                isChecked ? 'is-checked-standard text-role-primary' : 'text-role-secondary'
              } ${isLocked ? 'is-locked' : ''}`}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div
                  className={`w-10 h-10 shrink-0 radius-control flex items-center justify-center transition-colors ${
                    isChecked
                      ? 'bg-success-subtle text-success border border-success-subtle'
                      : 'surface-z2 text-role-muted group-hover:text-role-primary border-standard'
                  }`}
                >
                  {PILLAR_ICONS[pillar.key]}
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="font-bold text-sm text-role-primary leading-snug">
                    {pillar.titleFa}
                  </div>
                  <p className="text-xs text-role-secondary leading-relaxed text-start">
                    {pillar.subtitleFa}
                  </p>
                </div>
              </div>

              <div
                className={`entity-stamp-target w-7 h-7 ${
                  isChecked
                    ? 'is-checked-standard bg-success-subtle'
                    : 'text-transparent group-hover:border-hover'
                }`}
                aria-hidden="true"
              >
                <Check className="w-4 h-4" strokeWidth={2.5} />
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
