import React from 'react';
import { Briefcase } from 'lucide-react';

export interface CustomHabitFieldsProps {
  title: string;
  subtitle: string;
  onTitleChange: (value: string) => void;
  onSubtitleChange: (value: string) => void;
  idPrefix?: string;
  required?: boolean;
}

/**
 * Shared inputs for the user-defined 5th foundation habit (hardTask slot).
 */
export const CustomHabitFields: React.FC<CustomHabitFieldsProps> = ({
  title,
  subtitle,
  onTitleChange,
  onSubtitleChange,
  idPrefix = 'custom-habit',
  required = false,
}) => {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-1.5">
        <Briefcase className="w-3.5 h-3.5 text-role-secondary shrink-0" />
        <span className="text-xs font-bold text-role-primary">عادت شخصی (رکن پنجم)</span>
      </div>
      <p className="text-[11px] text-role-muted leading-relaxed text-right">
        چهار عادت پایه ثابت می‌مانند. رکن پنجم را خودت نام‌گذاری کن تا با زندگی و هدفت جور باشد.
      </p>
      <div>
        <label htmlFor={`${idPrefix}-title`} className="text-xs font-bold text-role-secondary block mb-1.5">
          نام عادت شخصی
        </label>
        <input
          id={`${idPrefix}-title`}
          type="text"
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          required={required}
          maxLength={80}
          placeholder="مثال: مدیتیشن ۱۰ دقیقه‌ای، تمرین زبان، تماس با مشتری"
          className="w-full surface-z2 border-standard focus:border-standard focus-ring-neutral radius-component p-3 text-xs sm:text-sm text-role-primary focus:outline-none transition-colors"
        />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-subtitle`} className="text-xs font-bold text-role-secondary block mb-1.5">
          معیار کوتاه اجرا (اختیاری)
        </label>
        <input
          id={`${idPrefix}-subtitle`}
          type="text"
          value={subtitle}
          onChange={(e) => onSubtitleChange(e.target.value)}
          maxLength={160}
          placeholder="مثال: هر روز قبل از ظهر، بدون بهانهٔ شب"
          className="w-full surface-z2 border-standard focus:border-standard focus-ring-neutral radius-component p-3 text-xs sm:text-sm text-role-primary focus:outline-none transition-colors"
        />
      </div>
    </div>
  );
};
