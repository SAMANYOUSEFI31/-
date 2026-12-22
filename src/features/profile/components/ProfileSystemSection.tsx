import React from 'react';
import { soundFX } from '../../../utils/audioEffects';
import { Activity, Check, Moon } from 'lucide-react';
import { OptionButton, Card, SectionHeader } from '../../../design-system';
import { EveningReminderSection } from './EveningReminderSection';

export interface ProfileSystemSectionProps {
  currentCutoff: number;
  cutoffHoursList: Array<{ hour: number; label: string }>;
  handleSelectCutoffHour: (hour: number) => void;
  analyticsOptOut: boolean;
  onToggleAnalyticsOptOut: (next: boolean) => void;
  /** Days the evening reminder would cover; null without a live season. */
  reminderRange: { from: string; until: string } | null;
}

export const ProfileSystemSection: React.FC<ProfileSystemSectionProps> = ({
  currentCutoff,
  cutoffHoursList,
  handleSelectCutoffHour,
  analyticsOptOut,
  onToggleAnalyticsOptOut,
  reminderRange,
}) => (
  // Settings page type (ADR-039): one section per subject, header outside the card, no icon boxes,
  // no state color. Backup, reset and account deletion live in «حساب» › «حریم خصوصی و داده‌ها» (PRD 4.2).
  <div className="ds-page-stack">
    <section aria-labelledby="settings-day-end-title" className="space-y-2">
      <SectionHeader id="settings-day-end-title" icon={<Moon aria-hidden="true" />} title="پایان روز" />
      <Card className="space-y-3">
        <p className="text-sm text-role-secondary leading-relaxed text-start">
          تیک‌ها تا این ساعت هنوز برای روز قبل ثبت می‌شوند.
        </p>
        <div role="radiogroup" aria-labelledby="settings-day-end-title" className="grid grid-cols-1 @md:grid-cols-2 gap-2">
          {cutoffHoursList.map((item) => {
            const isSelected = currentCutoff === item.hour;
            return (
              <OptionButton
                layout="tile"
                role="radio"
                aria-checked={isSelected}
                aria-pressed={isSelected}
                key={item.hour}
                type="button"
                onClick={() => handleSelectCutoffHour(item.hour)}
              >
                <span className="whitespace-nowrap">{item.label}</span>
                {isSelected ? <Check className="w-4 h-4 shrink-0" aria-hidden="true" /> : null}
              </OptionButton>
            );
          })}
        </div>
      </Card>
    </section>

    <EveningReminderSection range={reminderRange} />

    <section aria-labelledby="settings-analytics-title" className="space-y-2">
      <SectionHeader id="settings-analytics-title" icon={<Activity aria-hidden="true" />} title="رویدادهای محصولی" />
      <Card className="space-y-3">
        <p className="text-sm text-role-secondary leading-relaxed text-start">
          فقط زمان تصمیم‌ها (مثل باز شدن اپ یا حرکت بعدی) ثبت می‌شود، بدون هیچ متنی که نوشته‌ای.
        </p>
        <OptionButton
          layout="tile"
          type="button"
          role="switch"
          aria-checked={!analyticsOptOut}
          aria-pressed={!analyticsOptOut}
          id="settings-analytics-switch"
          onClick={() => {
            soundFX.playCheck();
            onToggleAnalyticsOptOut(!analyticsOptOut);
          }}
          className="w-full"
        >
          <span>ارسال رویدادهای محصولی</span>
          <span className="text-sm text-role-secondary">{!analyticsOptOut ? 'روشن' : 'خاموش'}</span>
        </OptionButton>
      </Card>
    </section>
  </div>
);
