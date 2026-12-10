import React from 'react';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { soundFX } from '../../../utils/audioEffects';
import {
  Settings,
  Clock,
  Database,
  Download,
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
  onExportData: () => void;
  onResetData: () => void;
  showNotice: (msg: string) => void;
}

export const ProfileSystemSection: React.FC<ProfileSystemSectionProps> = ({
  currentCutoff,
  cutoffHoursList,
  handleSelectCutoffHour,
  analyticsOptOut,
  onToggleAnalyticsOptOut,
  onExportData,
  onResetData,
  showNotice,
}) => (
            <div className="space-y-4">
              <div className="surface-z1 border-standard radius-modal p-5 sm:p-6 shadow-subtle space-y-6">
                {/* Master Header */}
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 radius-card surface-z2 flex items-center justify-center text-role-secondary shrink-0">
                    <Settings className="w-5 h-5 text-role-secondary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm sm:text-base font-bold text-role-primary">
                      تنظیمات و پیکربندی سامانه
                    </h3>
                    <p className="text-micro text-role-secondary mt-0.5 leading-relaxed">
                      شخصی‌سازی مهلت کات‌آف شبانه، خروجی داده‌ها و نگهداری پایگاه داده
                    </p>
                  </div>
                </div>

                {/* Sub-Card 1: Cutoff Hour Configuration */}
                <div className="surface-z2 border-standard radius-card p-4 sm:p-5 space-y-3.5">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 radius-component surface-z3 flex items-center justify-center text-role-secondary shrink-0">
                      <Moon className="w-4 h-4 text-role-secondary" />
                    </div>
                    <div>
                      <h4 className="text-xs sm:text-sm font-bold text-role-primary">
                        مهلت پایانی شبانه (مرز کات‌آف)
                      </h4>
                      <p className="text-micro text-role-secondary mt-0.5">
                        ثبت عادات تا پیش از این ساعت برای روز قبل محاسبه می‌شود.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 pt-1">
                    {cutoffHoursList.map(item => {
                      const isSelected = currentCutoff === item.hour;
                      return (
                        <button
                          key={item.hour}
                          type="button"
                          onClick={() => handleSelectCutoffHour(item.hour)}
                          className={`px-3.5 py-2.5 min-h-[44px] radius-component text-xs font-bold flex items-center justify-between border transition-colors cursor-pointer active:scale-[0.98] ${
                            isSelected
                              ? 'surface-z3 border-[var(--color-input-border-focus)] text-role-primary shadow-xs'
                              : 'surface-z1 hover:surface-z2 border-standard text-role-secondary hover:text-role-primary'
                          }`}
                        >
                          <span className="whitespace-nowrap">{item.label}</span>
                          {isSelected ? (
                            <span className="w-4 h-4 radius-capsule bg-white text-zinc-950 flex items-center justify-center font-black shrink-0">
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            </span>
                          ) : (
                            <span className="w-4 h-4 radius-capsule border border-standard surface-z3 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sub-Card 2: Product analytics privacy */}
                <div className="surface-z2 border-standard radius-card p-4 sm:p-5 space-y-3.5">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 radius-component surface-z3 flex items-center justify-center text-role-secondary shrink-0">
                      <ShieldCheck className="w-4 h-4 text-role-secondary" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="text-xs sm:text-sm font-bold text-role-primary">
                        رویدادهای محصولی
                      </h4>
                      <p className="text-micro text-role-secondary mt-0.5 leading-relaxed text-right">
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
                    className={`w-full px-3.5 py-2.5 min-h-[44px] radius-component text-xs font-bold flex items-center justify-between border transition-colors cursor-pointer active:scale-[0.98] ${
                      !analyticsOptOut
                        ? 'surface-z3 border-[var(--color-input-border-focus)] text-role-primary shadow-xs'
                        : 'surface-z1 hover:surface-z2 border-standard text-role-secondary hover:text-role-primary'
                    }`}
                  >
                    <span className="whitespace-nowrap">
                      {!analyticsOptOut ? 'ارسال رویدادها روشن است' : 'ارسال رویدادها خاموش است'}
                    </span>
                    <span
                      className={`w-4 h-4 radius-capsule shrink-0 transition-colors ${
                        !analyticsOptOut
                          ? 'bg-white text-zinc-950 flex items-center justify-center'
                          : 'border border-standard surface-z3'
                      }`}
                      aria-hidden
                    >
                      {!analyticsOptOut ? <Check className="w-2.5 h-2.5 stroke-[3]" /> : null}
                    </span>
                  </button>
                </div>

                {/* Sub-Card 3: Data Export & Backup Vault */}
                <div className="surface-z2 border-standard radius-card p-4 sm:p-5 space-y-3.5">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 radius-component surface-z3 flex items-center justify-center text-role-secondary shrink-0">
                      <Database className="w-4 h-4 text-role-secondary" />
                    </div>
                    <div>
                      <h4 className="text-xs sm:text-sm font-bold text-role-primary">
                        خروجی و نگهداری داده‌ها
                      </h4>
                      <p className="text-micro text-role-secondary mt-0.5">
                        دریافت خروجی استاندارد JSON برای نگهداری نسخه شخصی و انتقال داده‌ها
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 pt-1">
                    {/* Export JSON Action Row */}
                    <button
                      type="button"
                      onClick={() => {
                        soundFX.playCheck();
                        onExportData();
                        showNotice('فایل خروجی داده‌های شخصی بوشیدو ذخیره شد.');
                      }}
                      className="surface-z1 hover:surface-z3 border-standard text-role-primary p-3.5 sm:p-4 radius-component flex items-center justify-between gap-3.5 text-right transition-colors cursor-pointer active:scale-[0.98] group min-h-[52px]"
                    >
                      <div className="flex items-center gap-3.5 min-w-0 flex-1">
                        <div className="w-10 h-10 radius-component surface-z2 flex items-center justify-center text-role-secondary group-hover:text-role-primary transition-colors shrink-0">
                          <Download className="w-4.5 h-4.5" />
                        </div>
                        <div className="space-y-0.5 min-w-0 flex-1">
                          <span className="font-bold text-xs sm:text-sm text-role-primary block">دریافت خروجی داده‌ها (JSON)</span>
                          <p className="text-micro text-role-secondary leading-relaxed text-right">
                            دریافت نسخه پشتیبان و خروجی ساختاریافته از سوابق، چرخه‌ها و لاگ‌های نبرد
                          </p>
                        </div>
                      </div>
                      <span className="text-micro font-mono surface-z2 px-2.5 py-1 radius-capsule text-role-muted group-hover:text-role-secondary transition-colors shrink-0 select-none pointer-events-none">
                        JSON
                      </span>
                    </button>
                  </div>
                </div>

                {/* Sub-Card 4: Danger Zone */}
                <div className="surface-z2 border border-alert-subtle/40 radius-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start sm:items-center gap-3">
                    <div className="w-9 h-9 radius-card bg-alert-subtle border border-alert-subtle flex items-center justify-center text-alert shrink-0">
                      <AlertTriangle className="w-4.5 h-4.5" />
                    </div>
                    <div className="space-y-0.5 text-right">
                      <h4 className="font-bold text-xs sm:text-sm text-alert">
                        بازنشانی کل داده‌های سامانه
                      </h4>
                      <p className="text-micro text-role-secondary leading-relaxed">
                        تمام لاگ‌ها و سوابق پاک شده و سامانه به وضعیت اولیه بازمی‌گردد.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onResetData}
                    className="btn-contract-danger-subtle font-bold px-4 py-2.5 radius-card text-xs flex items-center justify-center gap-2 whitespace-nowrap shrink-0 shadow-xs min-h-[44px] focus-ring-tactical"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>بازنشانی به وضعیت اولیه</span>
                  </button>
                </div>
              </div>
            </div>
);
