import React from 'react';
import { soundFX } from '../../../utils/audioEffects';
import { AlertTriangle, RotateCcw, Check, Moon, ShieldCheck, Download } from 'lucide-react';
import { Button, OptionButton, Card, SectionHeader } from '../../../design-system';
import type { Cycle, DailyLog } from '../../../../shared/types';
import {
  buildExportPayload,
  downloadCsvExport,
  downloadJsonExport,
} from '../../../sync/dataExport';

export interface ProfileSystemSectionProps {
  currentCutoff: number;
  cutoffHoursList: Array<{ hour: number; label: string }>;
  handleSelectCutoffHour: (hour: number) => void;
  analyticsOptOut: boolean;
  onToggleAnalyticsOptOut: (next: boolean) => void;
  onResetData: () => void;
  showNotice: (msg: string) => void;
  cycles?: Cycle[];
  logs?: DailyLog[];
  reviews?: unknown[];
  goals?: unknown[];
}

export const ProfileSystemSection: React.FC<ProfileSystemSectionProps> = ({
  currentCutoff,
  cutoffHoursList,
  handleSelectCutoffHour,
  analyticsOptOut,
  onToggleAnalyticsOptOut,
  onResetData,
  showNotice,
  cycles = [],
  logs = [],
  reviews = [],
  goals = [],
}) => (
  // Settings page type (ADR-039): one section per subject, header outside the card, no icon boxes,
  // no state color. The danger action keeps its danger tone on the button only.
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

    <section aria-labelledby="settings-privacy-title" className="space-y-2">
      <SectionHeader id="settings-privacy-title" icon={<ShieldCheck aria-hidden="true" />} title="حریم خصوصی" />
      <Card className="space-y-4">
        <div className="space-y-3">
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
        </div>
        <div className="space-y-2 border-t border-standard pt-4">
          <p className="text-sm text-role-secondary leading-relaxed text-start">
            خروجی JSON و CSV رایگان است و بدون اینترنت از دادهٔ همین دستگاه ساخته می‌شود.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              type="button"
              onClick={() => {
                downloadJsonExport(buildExportPayload({ cycles, logs, reviews, goals }));
                showNotice('خروجی JSON آماده شد.');
              }}
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              خروجی JSON
            </Button>
            <Button
              variant="secondary"
              type="button"
              onClick={() => {
                downloadCsvExport(logs);
                showNotice('خروجی CSV آماده شد.');
              }}
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              خروجی CSV
            </Button>
          </div>
        </div>
      </Card>
    </section>

    <section aria-labelledby="settings-reset-title" className="space-y-2">
      <SectionHeader id="settings-reset-title" icon={<RotateCcw aria-hidden="true" />} title="بازنشانی" />
      <Card className="flex flex-col @md:flex-row @md:items-center justify-between gap-3">
        <p className="text-sm text-role-secondary leading-relaxed text-start">
          همهٔ فصل‌ها، روزها، مرورها و اهداف برای همیشه پاک می‌شوند؛ حساب می‌ماند.
        </p>
        <Button variant="danger-subtle" type="button" onClick={onResetData} className="shrink-0">
          <AlertTriangle className="w-4 h-4" aria-hidden="true" />
          بازنشانی همهٔ داده‌ها
        </Button>
      </Card>
    </section>
  </div>
);
