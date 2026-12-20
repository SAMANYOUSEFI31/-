import React, { useState } from 'react';
import { intentTextClass } from '../../shared/ui/intent';
import { 
  X, 
  BookMarked, 
  ShieldCheck, 
  Sun, 
  Dumbbell, 
  BookOpen, 
  PenTool, 
  Briefcase, 
  CheckCircle2, 
  Award, 
  AlertOctagon, 
  ChevronDown,
  ChevronUp,
  Target,
  Flame
} from 'lucide-react';
import { Dialog } from '../../shared/components/overlay/Dialog';
import { BUSHIDO_HABITS_PHILOSOPHY, BUSHIDO_SYSTEM_RULES, BUSHIDO_SPECIAL_MISSION_GUIDE } from '../../data/moreTabData';
import { HabitKey } from '../../../shared/types';
import { toPersianDigits } from '../../../shared/utils/numberUtils';

import { Button, RowButton, Badge, Card } from '../../design-system';
interface DisciplineRulesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const HABIT_ICONS_MAP: Record<HabitKey, React.ComponentType<{ className?: string }>> = {
  wakeUp: Sun,
  workout: Dumbbell,
  study: BookOpen,
  journal: PenTool,
  hardTask: Briefcase
};

const RULE_ICONS_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  CheckCircle2,
  Award,
  AlertOctagon
};

export const DisciplineRulesModal: React.FC<DisciplineRulesModalProps> = ({
  isOpen,
  onClose
}) => {
  const [expandedKey, setExpandedKey] = useState<HabitKey | null>('wakeUp');

  return (
    <Dialog
      open={isOpen}
      onClose={onClose}
      size="xl"
      titleId="discipline-rules-title"
      descriptionId="discipline-rules-description"
      panelClassName="overflow-hidden"
    >
        {/* Sticky Modal Header */}
        <div className="ds-panel-header">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="ds-section-icon">
              <BookMarked className="w-5 h-5 text-role-secondary" />
            </div>
            <div className="min-w-0">
              <h2 id="discipline-rules-title" className="font-bold text-base text-role-primary flex items-center gap-2 truncate">
                آیین‌نامه و ۵ قانون دیسیپلین بوشیدو
              </h2>
              <p id="discipline-rules-description" className="text-xs text-role-secondary leading-relaxed text-start">
                پنج پایه، امتیاز استاندارد، و قانون زنجیره
              </p>
            </div>
          </div>
          <Button variant="icon"
            type="button"
            onClick={onClose}
            className="shrink-0"
            title="بستن"
            aria-label="بستن"
          >
            <X className="w-5 h-5" />
          </Button>
        </div>

        {/* Scrollable Modal Content */}
        <div className="ds-panel-body flex-1 space-y-4">
          {/* Core Philosophy Banner */}
          <Card nested className="space-y-2">
            <div className="flex items-center gap-2 text-role-primary font-bold text-sm ">
              <ShieldCheck className="w-4 h-4 text-success shrink-0" />
              <span>قانون اساسی: ۵ پایه روزانه برای روز استاندارد ({toPersianDigits(8)} از {toPersianDigits(10)})</span>
            </div>
            <p className="text-xs text-role-secondary leading-relaxed">
              پنج تیک پایه در روز = امتیاز استاندارد ({toPersianDigits(8)} از {toPersianDigits(10)}). کمتر از این یعنی روز ناقص؛ زنجیره فقط با استاندارد حفظ می‌شود.
            </p>
          </Card>

          {/* 5 Pillars Accordion */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold text-role-primary">
                شرح و استانداردهای ۵ پایه انضباطی:
              </span>
              <span className="text-xs text-role-muted">
                (روی هر ستون ضربه بزنید)
              </span>
            </div>

            {BUSHIDO_HABITS_PHILOSOPHY.map((item, index) => {
              const IconComp = HABIT_ICONS_MAP[item.key] || Target;
              const isExpanded = expandedKey === item.key;

              return (
                <Card nested
                  key={item.key}
                  className="overflow-hidden"
                >
                  <RowButton
                    type="button"
                    onClick={() => setExpandedKey(isExpanded ? null : item.key)}
                    className="w-full"
                    aria-expanded={isExpanded}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 radius-control surface-z3 border-standard flex items-center justify-center shrink-0 text-role-secondary">
                        <IconComp className="w-4 h-4 text-role-secondary" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono text-role-muted">#{toPersianDigits(index + 1)}</span>
                          <h3 className="text-sm font-bold text-role-primary truncate">
                            {item.titleFa}
                          </h3>
                        </div>
                        <p className="text-xs text-role-secondary leading-relaxed text-start mt-0.5">
                          {item.subtitleFa}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-role-muted">
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </div>
                  </RowButton>

                  {isExpanded && (
                    <div className="px-4 pb-4 pt-1 space-y-3 text-xs border-t border-standard animate-in fade-in motion-reduce:animate-none">
                      {/* Standard */}
                      <div className="surface-z3 p-3 radius-control space-y-1">
                        <span className="font-bold text-success text-xs block">معیار استاندارد اجرا:</span>
                        <p className="text-role-secondary leading-relaxed">{item.dailyStandard}</p>
                      </div>

                      {/* Why it matters */}
                      <div className="surface-z3 p-3 radius-control space-y-1">
                        <span className="font-bold text-role-primary text-xs block">چرا حیاتی است؟</span>
                        <p className="text-role-secondary leading-relaxed">{item.whyItMatters}</p>
                      </div>

                      {/* Traps and Tactical advice */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div className="surface-z3 p-3 radius-control space-y-1">
                          <span className="font-bold text-role-primary text-xs block">دام‌های رایج:</span>
                          <p className="text-role-secondary leading-relaxed">{item.commonPitfalls}</p>
                        </div>
                        <div className="surface-z3 p-3 radius-control space-y-1">
                          <span className="font-bold text-role-primary text-xs block">قانون تاکتیکی پیروزی:</span>
                          <p className="text-role-secondary leading-relaxed">{item.tacticalAdvice}</p>
                        </div>
                      </div>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>

          {/* Special Mission Philosophy & 90-Day Goal */}
          <Card nested className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Target className="w-4 h-4 text-reward shrink-0" />
                <h3 className="text-sm font-bold text-role-primary">
                  {BUSHIDO_SPECIAL_MISSION_GUIDE.title}
                </h3>
              </div>
              <Badge intent="reward">
                +{toPersianDigits(2)} امتیاز تسلط
              </Badge>
            </div>
            <p className="text-xs text-role-secondary leading-relaxed">
              {BUSHIDO_SPECIAL_MISSION_GUIDE.howItWorks}
            </p>
            <div className="surface-z3 p-2 radius-control text-xs text-role-secondary leading-relaxed">
              <span className="font-bold text-role-primary block mb-0.5">معیار ثبت:</span>
              {BUSHIDO_SPECIAL_MISSION_GUIDE.criteria}
            </div>
          </Card>

          {/* 4 System Discipline Laws */}
          <div className="space-y-2 pt-1">
            <span className="text-xs font-bold text-role-primary px-1 block">
              قوانین چهارگانه حاکم بر ثبت، امتیاز و زنجیره:
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {BUSHIDO_SYSTEM_RULES.map(rule => {
                const IconComp = RULE_ICONS_MAP[rule.iconName] || ShieldCheck;

                const iconColor = intentTextClass(rule.intent);

                return (
                  <Card nested key={rule.id} className="space-y-2 flex flex-col justify-between">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <IconComp className={`w-4 h-4 ${iconColor} shrink-0`} />
                          <span className="text-xs font-bold text-role-primary truncate">{rule.title}</span>
                        </div>
                        <Badge intent={rule.intent}>
                          {rule.badge}
                        </Badge>
                      </div>
                      <p className="text-xs text-role-secondary leading-relaxed">
                        {rule.description}
                      </p>
                    </div>
                  </Card>
                );
              })}
            </div>
          </div>
        </div>

        {/* Sticky Modal Footer */}
        <div className="ds-panel-actions">
          <Button variant="primary"
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto"
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>متوجه شدم</span>
          </Button>
        </div>
    </Dialog>
  );
};
