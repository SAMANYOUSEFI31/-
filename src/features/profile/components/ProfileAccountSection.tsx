import React from 'react';
import { UserProfile } from '../../../types';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { formatPersianDate } from '../../../shared/utils/dateUtils';
import { soundFX } from '../../../utils/audioEffects';
import {
  User,
  Crown,
  ShieldCheck,
  LogIn,
  LogOut,
  CheckCircle2,
} from 'lucide-react';

export interface ProfileAccountSectionProps {
  userProfile: UserProfile;
  vipDaysRemaining: number | null;
  onOpenPaymentModal: () => void;
  onOpenAuthModal: () => void;
  onLogout: () => void;
  onNavigateToAdmin: () => void;
  isLoggedIn: boolean;
}

export const ProfileAccountSection: React.FC<ProfileAccountSectionProps> = ({
  userProfile,
  vipDaysRemaining,
  onOpenPaymentModal,
  onOpenAuthModal,
  onLogout,
  onNavigateToAdmin,
  isLoggedIn,
}) => (
            <div className="space-y-4">
              <div className="surface-z1 border-standard radius-overlay p-5 sm:p-6 shadow-raised space-y-5">
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 radius-container surface-z2 flex items-center justify-center text-role-secondary shrink-0">
                    <User className="w-5 h-5 text-role-secondary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-base font-bold text-role-primary">
                      پروفایل و اشتراک سامورایی
                    </h3>
                    <p className="text-xs text-role-secondary mt-0.5 leading-relaxed">
                      مشخصات هویتی و وضعیت فعال بودن قابلیت‌های ویژه
                    </p>
                  </div>
                </div>

                {/* Identity Card */}
                <div className="surface-z2 border-standard radius-container p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-role-secondary">نام / شناسه کاربری:</span>
                    <span className="font-bold text-role-primary">
                      {userProfile.name || 'سامورایی بوشیدو'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="text-role-secondary">شماره موبایل / ایمیل:</span>
                    <span className="font-mono text-role-primary font-bold" dir="ltr">
                      {userProfile.phoneNumber || userProfile.email || 'حساب کاربری مهمان (لوکال)'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="text-role-secondary">سطح دسترسی سامانه:</span>
                    <span className={`font-bold flex items-center gap-1.5 ${
                      userProfile.isVip ? 'text-reward' : 'text-role-muted'
                    }`}>
                      {userProfile.isVip ? (
                        <>
                          <Crown className="w-3.5 h-3.5" />
                          <span>اشتراک سامورایی ویژه (VIP)</span>
                        </>
                      ) : (
                        <span>طرح استاندارد (پایه)</span>
                      )}
                    </span>
                  </div>

                  {userProfile.isVip && (
                    <>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-role-secondary">تاریخ انقضای اشتراک:</span>
                        <span className="font-mono text-role-primary">
                          {userProfile.vipExpiresAt ? formatPersianDate(userProfile.vipExpiresAt.split('T')[0]) : 'نامحدود'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-role-secondary">اعتبار باقی‌مانده:</span>
                        <span className="font-bold text-success">
                          {toPersianDigits(vipDaysRemaining)} روز
                        </span>
                      </div>
                    </>
                  )}

                  {!userProfile.isVip && (
                    <p className="text-xs text-role-secondary leading-relaxed surface-z3 p-3 radius-control text-right mt-2">
                      چرخه، اهداف و بانک عادت برای همه رایگان است. اشتراک VIP دسترسی کامل به راهنمای اجرایی ماهانه را باز می‌کند.
                    </p>
                  )}
                </div>

                {/* Account Actions & Subscriptions */}
                <div className="pt-2 space-y-2.5 relative z-10">
                  {/* VIP CTA */}
                  {userProfile.isVip ? (
                    <button
                      type="button"
                      onClick={onOpenPaymentModal}
                      className="btn-contract-mastery w-full font-bold text-xs py-3 radius-container flex items-center justify-center gap-2 shadow-raised whitespace-nowrap focus-ring-tactical"
                    >
                      <Crown className="w-4 h-4 text-canvas-root" />
                      <span>تمدید اشتراک سامورایی ویژه (VIP)</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onOpenPaymentModal}
                      className={`${
                        isLoggedIn
                          ? 'btn-contract-mastery font-bold shadow-raised'
                          : 'btn-contract-secondary font-bold'
                      } w-full text-xs py-3 radius-container flex items-center justify-center gap-2 whitespace-nowrap focus-ring-tactical`}
                    >
                      <Crown className={`w-4 h-4 ${isLoggedIn ? 'text-canvas-root' : 'text-reward'}`} />
                      <span>ارتقا به حساب سامورایی ویژه (VIP)</span>
                    </button>
                  )}

                  {/* Auth Action */}
                  {isLoggedIn ? (
                    <div className="space-y-2 pt-1">
                      {userProfile.isAdmin === true && (
                        <button
                          type="button"
                          onClick={() => {
                            soundFX.playCheck();
                            onNavigateToAdmin();
                          }}
                          className="btn-contract-secondary w-full text-xs font-bold py-3 radius-container flex items-center justify-center gap-2 whitespace-nowrap shadow-raised focus-ring-tactical"
                        >
                          <ShieldCheck className="w-4 h-4 text-role-secondary" />
                          <span>
                            پنل مدیریت سامانه (
                            <span dir="ltr" className="font-mono">
                              /admin
                            </span>
                            )
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          soundFX.playSlash();
                          onLogout();
                        }}
                        className="btn-contract-secondary w-full text-role-muted hover:text-role-primary text-xs font-bold py-2.5 radius-container flex items-center justify-center gap-1.5 whitespace-nowrap focus-ring-tactical"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>خروج از حساب کاربری</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2 pt-1">
                      <button
                        type="button"
                        onClick={onOpenAuthModal}
                        className="btn-contract-mastery w-full text-xs font-bold py-3 radius-container flex items-center justify-center gap-1.5 whitespace-nowrap shadow-raised focus-ring-tactical"
                      >
                        <LogIn className="w-4 h-4 text-canvas-root" />
                        <span>ورود یا ایجاد حساب کاربری</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
);
