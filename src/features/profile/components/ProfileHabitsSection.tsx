import React from 'react';
import { intentTextClass } from '../../../shared/ui/intent';
import { HabitKey, Cycle } from '../../../../shared/types';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';
import {
  BUSHIDO_HABITS_PHILOSOPHY,
  BUSHIDO_SYSTEM_RULES,
  BUSHIDO_SPECIAL_MISSION_GUIDE,
} from '../../../data/moreTabData';
import {
  Briefcase,
  Sun,
  Dumbbell,
  BookOpen,
  PenTool,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Award,
  AlertOctagon,
  Target,
  Sparkles,
  Compass,
  Smartphone,
  Share,
  BookMarked,
  ShieldCheck,
  Download,
} from 'lucide-react';

import { Button, CardButton, RowButton, Card, Badge } from '../../../design-system';
const HABIT_ICONS_MAP: Record<HabitKey, React.ComponentType<{ className?: string }>> = {
  wakeUp: Sun,
  workout: Dumbbell,
  study: BookOpen,
  journal: PenTool,
  hardTask: Briefcase,
};

const RULE_ICONS_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  CheckCircle2,
  Award,
  AlertOctagon,
};

export interface ProfileHabitsSectionProps {
  currentCycle?: Cycle | null;
  /** Fifth-habit editing lives in cycle settings (ADR-026 §2). */
  onOpenCycleSettings?: () => void;
  expandedHabitKey: HabitKey | string | null;
  setExpandedHabitKey: React.Dispatch<React.SetStateAction<HabitKey | string | null>>;
  onReplayTour?: () => void;
}

export const ProfileHabitsSection: React.FC<ProfileHabitsSectionProps> = ({
  currentCycle,
  onOpenCycleSettings,
  expandedHabitKey,
  setExpandedHabitKey,
  onReplayTour,
}) => (
            <div className="space-y-4">
              {currentCycle && onOpenCycleSettings ? (
                <CardButton
                  type="button"
                  onClick={onOpenCycleSettings}
                >
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-[1lh] w-[1lh] shrink-0 items-center justify-center">
                      <Briefcase className="w-5 h-5 text-role-secondary" />
                    </span>
                    <div className="min-w-0">
                      <span className="block text-sm font-bold text-role-primary">
                        عادت پنجم: {currentCycle.customHabitTitle || 'عادت پنجم'}
                      </span>
                      <span className="block text-xs text-role-secondary mt-0.5">ویرایش در تنظیمات چرخه</span>
                    </div>
                  </div>
                </CardButton>
              ) : null}

              <Card className="space-y-4">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 radius-container surface-z2 flex items-center justify-center text-role-secondary shrink-0">
                    <BookMarked className="w-5 h-5 text-role-secondary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-base font-bold text-role-primary">
                      راهنمای پایه‌های روزانه
                    </h3>
                    <p className="text-xs text-role-secondary mt-0.5 leading-relaxed">
                      معنی هر عادت، حداقل معتبر اجرا، و چند نکتهٔ کاربردی
                    </p>
                  </div>
                </div>

                <div className="surface-z2 p-4 radius-container text-xs text-role-secondary leading-relaxed text-start">
                  چهار عادت اصلی ثابت می‌مانند. برای جزئیات هر عادت، روی آن بزن:
                </div>

                {/* Habit Cards Accordion */}
                <div className="space-y-2 pt-1">
                  {BUSHIDO_HABITS_PHILOSOPHY.map(item => {
                    const isExpanded = expandedHabitKey === item.key;
                    return (
                      <Card nested
                        key={item.key}
                        className="overflow-hidden"
                      >
                        <RowButton
                          type="button"
                          onClick={() => {
                            setExpandedHabitKey(isExpanded ? null : item.key);
                          }}
                          className="w-full group"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className={`w-9 h-9 radius-control flex items-center justify-center shrink-0 border transition ${
                              isExpanded
                                ? 'surface-z3 border-standard text-role-primary'
                                : 'surface-z2 border-standard text-role-secondary group-hover:text-role-primary'
                            }`}>
                              {React.createElement(HABIT_ICONS_MAP[item.key], { className: "w-5 h-5" })}
                            </div>
                            <div className="min-w-0">
                              <h4 className="text-sm font-bold text-role-primary">
                                {item.titleFa}
                              </h4>
                              <p className="text-xs text-role-secondary leading-relaxed">
                                {item.subtitleFa}
                              </p>
                            </div>
                          </div>

                          <div className="shrink-0 text-role-muted">
                            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          </div>
                        </RowButton>

                        {isExpanded && (
                          <div className="px-4 pb-4 pt-1 space-y-3 text-xs border-t border-subtle">
                            <div className="surface-z3 p-3 radius-control space-y-1">
                              <span className="font-bold text-role-primary text-xs block">چرا حیاتی است؟</span>
                              <p className="text-role-secondary leading-relaxed text-start">{item.whyItMatters}</p>
                            </div>

                            <div className="surface-z3 p-3 radius-control space-y-1">
                              <span className="font-bold text-success text-xs block">معیار استاندارد اجرا:</span>
                              <p className="text-role-secondary leading-relaxed text-start">{item.dailyStandard}</p>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <div className="surface-z3 p-3 radius-control space-y-1">
                                <span className="font-bold text-role-primary text-xs block">دام‌های رایج:</span>
                                <p className="text-role-secondary leading-relaxed text-start">{item.commonPitfalls}</p>
                              </div>

                              <div className="surface-z3 p-3 radius-control space-y-1">
                                <span className="font-bold text-role-primary text-xs block">تاکتیک و راهکار:</span>
                                <p className="text-role-secondary leading-relaxed text-start">{item.tacticalAdvice}</p>
                              </div>
                            </div>
                          </div>
                        )}
                      </Card>
                    );
                  })}
                </div>
              </Card>

              {/* Special Mission Philosophy & 90-Day Goal */}
              <Card id="guide-special-mission-card" className="space-y-4">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 radius-container surface-z2 flex items-center justify-center text-role-secondary shrink-0">
                    <Target className="w-5 h-5 text-reward" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-role-primary">
                        {BUSHIDO_SPECIAL_MISSION_GUIDE.title}
                      </h3>
                      <Badge intent="reward">
                        +{toPersianDigits(2)} امتیاز تسلط
                      </Badge>
                    </div>
                    <p className="text-xs text-role-secondary mt-0.5 leading-relaxed">
                      {BUSHIDO_SPECIAL_MISSION_GUIDE.subtitle}
                    </p>
                  </div>
                </div>

                <Card nested className="space-y-3">
                  <p className="text-sm text-role-secondary leading-relaxed text-start">
                    {BUSHIDO_SPECIAL_MISSION_GUIDE.howItWorks}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="surface-z3 p-3 radius-control space-y-1">
                      <span className="font-bold text-role-primary text-xs block">معیار ثبت ماموریت:</span>
                      <p className="text-xs text-role-secondary leading-relaxed text-start">
                        {BUSHIDO_SPECIAL_MISSION_GUIDE.criteria}
                      </p>
                    </div>
                    <div className="surface-z3 p-3 radius-control space-y-1">
                      <span className="font-bold text-role-primary text-xs block">تاکتیک نبرد:</span>
                      <p className="text-xs text-role-secondary leading-relaxed text-start">
                        {BUSHIDO_SPECIAL_MISSION_GUIDE.tacticalTip}
                      </p>
                    </div>
                  </div>
                </Card>
              </Card>

              {/* 4 System Discipline Laws */}
              <Card id="guide-discipline-laws-card" className="space-y-4">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 radius-container surface-z2 flex items-center justify-center text-role-secondary shrink-0">
                    <ShieldCheck className="w-5 h-5 text-role-secondary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-base font-bold text-role-primary">
                      قوانین چهارگانه حاکم بر ثبت، امتیاز و زنجیره
                    </h3>
                    <p className="text-xs text-role-secondary mt-0.5 leading-relaxed">
                      اصول قطعی و غیرقابل تغییر سامانه برای ارزیابی روزانه، زنجیره استمرار و مرور اختیاری
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  {BUSHIDO_SYSTEM_RULES.map(rule => {
                    const IconComp = RULE_ICONS_MAP[rule.iconName] || ShieldCheck;

                    const iconColor = intentTextClass(rule.intent);

                    return (
                      <Card nested
                        key={rule.id}
                        className="space-y-2 flex flex-col justify-between"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="w-8 h-8 radius-control surface-z3 border-standard flex items-center justify-center shrink-0">
                                <IconComp className={`w-4 h-4 ${iconColor}`} />
                              </div>
                              <h4 className="text-sm font-bold text-role-primary">
                                {rule.title}
                              </h4>
                            </div>
                            <Badge intent={rule.intent}>
                              {rule.badge}
                            </Badge>
                          </div>
                          <p className="text-xs text-role-secondary leading-relaxed text-start">
                            {rule.description}
                          </p>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </Card>

              {/* Replay Tour Trigger Card */}
              {onReplayTour && (
                <Card id="guide-replay-tour-card" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-0.5">
                    <h4 className="text-sm font-bold text-role-primary">
                      راهنمای تصویری میدان نبرد (Coach Marks)
                    </h4>
                    <p className="text-xs text-role-secondary">
                      مرور ۴ بخش کلیدی میدان نبرد: پایه‌ها، روز استاندارد، ماموریت ویژه و ناوبری
                    </p>
                  </div>
                  <Button variant="secondary"
                    id="guide-replay-tour-btn"
                    type="button"
                    onClick={onReplayTour}
                    className="shrink-0"
                  >
                    <Compass className="w-4 h-4 text-role-secondary" />
                    <span>مشاهده مجدد راهنمای میدانی</span>
                  </Button>
                </Card>
              )}

              {/* Cross-Platform Device Installation Guide */}
              <Card id="guide-install-device-card" className="text-start space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 radius-container surface-z2 flex items-center justify-center text-role-secondary shrink-0">
                    <Download className="w-5 h-5 text-role-secondary" />
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <h4 className="text-sm font-bold text-role-primary">
                      نصب روی دستگاه / صفحه اصلی
                    </h4>
                    <p className="text-xs text-role-secondary leading-relaxed">
                      برای استفاده تمام‌صفحه، دسترسی سریع و اجرای روان‌تر آفلاین بدون کادر مرورگر:
                    </p>
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  {/* Android */}
                  <div id="guide-android-install-item" className="surface-z2 border-standard radius-control p-3 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-role-primary">اندروید (Android)</span>
                      <Badge>
                        Chrome
                      </Badge>
                    </div>
                    <p className="text-xs text-role-secondary leading-relaxed">
                      در صورت نمایش پیشنهاد نصب درون سامانه، آن را تایید کنید؛ در غیر این صورت از منوی مرورگر (مانند Chrome) گزینه «نصب برنامه» (Install app) یا «افزودن به صفحه اصلی» (Add to Home screen) را بزنید.
                    </p>
                  </div>

                  {/* iPhone / iPad */}
                  <div id="guide-ios-install-backup-card" className="surface-z2 border-standard radius-control p-3 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-role-primary">آیفون و آیپد (iOS)</span>
                      <Badge>
                        Safari
                      </Badge>
                    </div>
                    <p className="text-xs text-role-secondary leading-relaxed">
                      در مرورگر Safari دکمه اشتراک‌گذاری (Share) در نوار ابزار را لمس کرده و گزینه «افزودن به صفحه اصلی» (Add to Home Screen) را برای افزودن به صفحه اصلی در آیفون انتخاب کنید.
                    </p>
                  </div>

                  {/* Windows / Desktop */}
                  <div id="guide-desktop-install-item" className="surface-z2 border-standard radius-control p-3 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-role-primary">ویندوز و رایانه (Desktop)</span>
                      <Badge>
                        Chrome / Edge
                      </Badge>
                    </div>
                    <p className="text-xs text-role-secondary leading-relaxed">
                      در مرورگر Chrome یا Edge روی آیکون نصب در نوار آدرس کلیک کنید، یا از منوی مرورگر گزینه «نصب برنامه» (Install app) را برگزینید.
                    </p>
                  </div>
                </div>
              </Card>
            </div>
);
