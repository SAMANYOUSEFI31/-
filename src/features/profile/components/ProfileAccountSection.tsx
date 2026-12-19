import React from 'react';
import { UserProfile } from '../../../../shared/types';
import { soundFX } from '../../../utils/audioEffects';
import { User, LogIn, LogOut } from 'lucide-react';

import { Button } from '../../../design-system';
import { DeleteAccountPanel } from '../DeleteAccountPanel';
import { SubscriptionPanel } from './SubscriptionPanel';
export interface ProfileAccountSectionProps {
  userProfile: UserProfile;
  onOpenPaymentModal: () => void;
  onOpenAuthModal: () => void;
  onLogout: () => void;
  isLoggedIn: boolean;
  authToken?: string | null;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const ProfileAccountSection: React.FC<ProfileAccountSectionProps> = ({
  userProfile,
  onOpenPaymentModal,
  onOpenAuthModal,
  onLogout,
  isLoggedIn,
  authToken = null,
  onShowToast,
}) => (
            <div className="space-y-4">
              <div className="surface-z1 border-standard radius-overlay p-5 sm:p-6 shadow-raised space-y-5">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 radius-container surface-z2 flex items-center justify-center text-role-secondary shrink-0">
                    <User className="w-5 h-5 text-role-secondary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-base font-bold text-role-primary">
                      پروفایل و اشتراک
                    </h3>
                    <p className="text-xs text-role-secondary mt-0.5 leading-relaxed">
                      مشخصات حساب و وضعیت اشتراک راهنما
                    </p>
                  </div>
                </div>

                {/* Identity Card */}
                <div className="surface-z2 border-standard radius-container p-4 space-y-2">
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
                </div>

                <SubscriptionPanel userProfile={userProfile} onOpenPaymentModal={onOpenPaymentModal} />

                {/* Account Actions */}
                <div className="pt-2 space-y-2 relative z-10">
                  {/* Auth Action */}
                  {isLoggedIn ? (
                    <div className="space-y-2 pt-1">
                      <Button variant="secondary"
                        type="button"
                        onClick={() => {
                          soundFX.playSlash();
                          onLogout();
                        }}
                        className="w-full text-role-muted hover:text-role-primary text-xs font-bold py-3 radius-container flex items-center justify-center gap-2 whitespace-nowrap focus-ring-tactical"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>خروج از حساب کاربری</span>
                      </Button>
                      <DeleteAccountPanel
                        authToken={authToken}
                        ownerId={userProfile.id}
                        onDeleted={onLogout}
                        onShowToast={onShowToast}
                      />
                    </div>
                  ) : (
                    <div className="space-y-2 pt-1">
                      <Button variant="mastery"
                        type="button"
                        onClick={onOpenAuthModal}
                        className="w-full text-xs font-bold py-3 radius-container flex items-center justify-center gap-2 whitespace-nowrap shadow-raised focus-ring-tactical"
                      >
                        <LogIn className="w-4 h-4 text-canvas-root" />
                        <span>ورود یا ایجاد حساب کاربری</span>
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </div>
);
