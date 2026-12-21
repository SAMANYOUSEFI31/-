import React from 'react';
import { UserProfile } from '../../../../shared/types';
import { soundFX } from '../../../utils/audioEffects';
import { User, LogIn, LogOut } from 'lucide-react';

import { Button, Card, List, ListRow, SectionHeader } from '../../../design-system';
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
  // Settings page type (ADR-039): section header outside the card; identity as fact rows.
  <section aria-labelledby="settings-account-title" className="space-y-2">
    <SectionHeader id="settings-account-title" icon={<User aria-hidden="true" />} title="حساب" />
    <Card className="space-y-4">
      <List aria-label="مشخصات حساب">
        <ListRow className="ds-row-item ds-row-static">
          <span className="ds-row-item__meta flex-1 text-start">نام</span>
          <span className="ds-row-item__title">{userProfile.name || 'سامورایی بوشیدو'}</span>
        </ListRow>
        <ListRow className="ds-row-item ds-row-static">
          <span className="ds-row-item__meta flex-1 text-start">شماره یا ایمیل</span>
          <span className="ds-row-item__title font-mono" dir="ltr">
            {userProfile.phoneNumber || userProfile.email || 'بدون حساب'}
          </span>
        </ListRow>
      </List>

      <SubscriptionPanel userProfile={userProfile} onOpenPaymentModal={onOpenPaymentModal} />

      {isLoggedIn ? (
        <div className="space-y-2 border-t border-standard pt-4">
          <Button
            variant="secondary"
            type="button"
            onClick={() => {
              soundFX.playSlash();
              onLogout();
            }}
            className="w-full"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>خروج از حساب</span>
          </Button>
          <DeleteAccountPanel
            authToken={authToken}
            ownerId={userProfile.id}
            onDeleted={onLogout}
            onShowToast={onShowToast}
          />
        </div>
      ) : (
        <Button variant="primary" type="button" onClick={onOpenAuthModal} className="w-full">
          <LogIn className="w-4 h-4" aria-hidden="true" />
          <span>ورود یا ساخت حساب</span>
        </Button>
      )}
    </Card>
  </section>
);
