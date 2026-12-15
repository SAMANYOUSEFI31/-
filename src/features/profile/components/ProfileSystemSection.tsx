import React from 'react';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { soundFX } from '../../../utils/audioEffects';
import {
  Settings,
  Clock,
  AlertTriangle,
  RotateCcw,
  Check,
  Moon,
  ShieldCheck,
} from 'lucide-react'

export interface ProfileSystemSectionProps {
  currentCutoff: number;
  cutoffHoursList: Array<{ hour: number; label: string }>;
  handleSelectCutoffHour: (hour: number) => void;
  analyticsOptOut: boolean;
  onToggleAnalyticsOptOut: (next: boolean) => void;
  onResetData: () => void;
  showNotice: (msg: string) => void;
}

export const ProfileSystemSection: React.FC<ProfileSystemSectionProps> = ({
  currentCutoff,
  cutoffHoursList,
  handleSelectCutoffHour,
  analyticsOptOut,
  onToggleAnalyticsOptOut,
  onResetData,
  showNotice,
}) => (
            <div className="space-y-4">
              <div className="surface-z1 border-standard radius-overlay p-5 sm:p-6 shadow-raised space-y-6">
                {/* Master Header */}
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 radius-container surface-z2 flex items-center justify-center text-role-secondary shrink-0">
                    <Settings className="w-5 h-5 text-role-secondary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-base font-bold text-role-primary">
                      تنظیمات و پیکربندی سامانه
                    </h3>
                    <p className="text-xs text-role-secondary mt-0.5 leading-relaxed">
                      مهلت کات‌آف شبانه، حریم داده و بازنشانی
                    </p>
                  </div>
                </div>

                {/* Sub-Card 1: Cutoff Hour Configuration */}
                <div className="surface-z2 border-standard radius-container p-4 sm:p-5 space-y-3.5">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 radius-control surface-z3 flex items-center justify-center text-role-secondary shrink-0">
                      <Moon className="w-4 h-4 text-role-secondary" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-role-primary">
                        مهلت پایانی شبانه (مرز کات‌آف)
                      </h4>
                      <p className="text-xs text-role-secondary mt-0.5">
                        ثبت عادات تا پیش از این ساعت برای روز قبل محاسبه می‌شود.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 @md:grid-cols-2 @2xl:grid-cols-3 gap-2 pt-1">
                    {cutoffHoursList.map(item => {
                      const isSelected = currentCutoff === item.hour;
                      return (
                        <button
                          key={item.hour}
                          type="button"
                          onClick={() => handleSelectCutoffHour(item.hour)}
                          className={`px-3.5 py-2.5 min-h-11 radius-control text-xs font-bold flex items-center justify-between border transition-colors cursor-pointer active:scale-[0.98] ${
                            isSelected
                              ? 'surface-z3 border-[var(--border-input-hover)] text-role-primary shadow-raised'
                              : 'surface-z1 hover:surface-z2 border-standard text-role-secondary hover:text-role-primary'
                          }`}
                        >
                          <span className="whitespace-nowrap">{item.label}</span>
                          {isSelected ? (
                            <span className="w-4 h-4 radius-pill bg-white text-canvas-root flex items-center justify-center font-bold shrink-0">
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            </span>
                          ) : (
                            <span className="w-4 h-4 radius-pill border border-standard surface-z3 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sub-Card 2: Product analytics privacy */}
                <div className="surface-z2 border-standard radius-container p-4 sm:p-5 space-y-3.5">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 radius-control surface-z3 flex items-center justify-center text-role-secondary shrink-0">
                      <ShieldCheck className="w-4 h-4 text-role-secondary" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="text-sm font-bold text-role-primary">
                        رویدادهای محصولی
                      </h4>
                      <p className="text-xs text-role-secondary mt-0.5 leading-relaxed text-right">
                        فقط زمان‌های تصمیم (مثل باز شدن اپ یا حرکت بعدی) بدون متن آزاد تو ثبت می‌شود تا مسیر محصول روشن بماند.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={!analyticsOptOut}
                    onClick={() => {
                      soundFX.playCheck();
                      onToggleAnalyticsOptOut(!analyticsOptOut);
                    }}
                    className={`w-full px-3.5 py-2.5 min-h-11 radius-control text-xs font-bold flex items-center justify-between border transition-colors cursor-pointer active:scale-[0.98] ${
                      !analyticsOptOut
                        ? 'surface-z3 border-[var(--border-input-hover)] text-role-primary shadow-raised'
                        : 'surface-z1 hover:surface-z2 border-standard text-role-secondary hover:text-role-primary'
                    }`}
                  >
                    <span className="whitespace-nowrap">
                      {!analyticsOptOut ? 'ارسال رویدادها روشن است' : 'ارسال رویدادها خاموش است'}
                    </span>
                    <span
                      className={`w-4 h-4 radius-pill shrink-0 transition-colors ${
                        !analyticsOptOut
                          ? 'bg-white text-canvas-root flex items-center justify-center'
                          : 'border border-standard surface-z3'
                      }`}
                      aria-hidden
                    >
                      {!analyticsOptOut ? <Check className="w-2.5 h-2.5 stroke-[3]" /> : null}
                    </span>
                  </button>
                </div>

                {/* Sub-Card 4: Danger Zone */}
                <div className="surface-z2 border border-danger-subtle radius-container p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start sm:items-center gap-3">
                    <div className="w-9 h-9 radius-container bg-danger-subtle border border-danger-subtle flex items-center justify-center text-danger shrink-0">
                      <AlertTriangle className="w-4.5 h-4.5" />
                    </div>
                    <div className="space-y-0.5 text-right">
                      <h4 className="font-bold text-sm text-danger">
                        بازنشانی همهٔ داده‌ها
                      </h4>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onResetData}
                    className="btn-contract-danger-subtle font-bold px-4 py-2.5 radius-container text-xs flex items-center justify-center gap-2 whitespace-nowrap shrink-0 shadow-raised min-h-11 focus-ring-tactical"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>بازنشانی</span>
                  </button>
                </div>
              </div>
            </div>
);
