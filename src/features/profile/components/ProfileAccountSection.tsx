import React, { useEffect, useState } from 'react';
import type { UserProfile } from '../../../../shared/types';
import { soundFX } from '../../../utils/audioEffects';
import { AlertTriangle, Download, KeyRound, LogIn, LogOut, ShieldCheck, User } from 'lucide-react';

import { Button, Card, List, ListRow, SectionHeader } from '../../../design-system';
import { DeleteAccountPanel } from '../DeleteAccountPanel';
import { SubscriptionPanel } from './SubscriptionPanel';
import { readCachedProgressList, refreshGuideProgressCache } from '../../bootcamp/bootcampOfflineCache';
import { buildExportPayload, downloadJsonExport, type ExportSource } from '../../../sync/dataExport';

export interface ProfileAccountSectionProps {
  /** The list of the account's pages, right under the identity so it needs no scroll. */
  links?: React.ReactNode;
  userProfile: UserProfile;
  onOpenPaymentModal: () => void;
  onOpenAuthModal: () => void;
  onSetPassword: () => void;
  onLogoutOthers: () => Promise<void>;
  onLogout: () => void;
  isLoggedIn: boolean;
  authToken?: string | null;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
  onResetData?: () => void;
  /** Everything the user wrote on this device, for the JSON backup (PRD 4.2). */
  backup?: ExportSource;
}

/**
 * «حساب» (settings page type, ADR-039, ADR-048): who you are, the pages list, the season pass, then
 * «حریم خصوصی و داده‌ها» with the account backup, reset and account deletion together (PRD 4.2):
 * the user's rights over their data in one quiet place, never in a showcase and never gated.
 */
export const ProfileAccountSection: React.FC<ProfileAccountSectionProps> = ({
  links,
  userProfile,
  onOpenPaymentModal,
  onOpenAuthModal,
  onSetPassword,
  onLogoutOthers,
  onLogout,
  isLoggedIn,
  authToken = null,
  onShowToast,
  onResetData,
  backup,
}) => {
  // Lesson marks live in the guide's own cache, filled only when the guide is opened. Fetch them
  // here so the backup is complete; the click itself stays synchronous (Safari drops a late one).
  useEffect(() => {
    if (authToken) void refreshGuideProgressCache(authToken).catch(() => {});
  }, [authToken]);

  const [leavingOthers, setLeavingOthers] = useState(false);

  return (
  <div className="ds-page-stack">
    <section aria-label="مشخصات حساب">
      <Card>
        {/* Signed in and offline: the number is not kept on the device, the name is. */}
        {isLoggedIn || authToken ? (
          <div className="flex items-center gap-2" id="account-identity">
            <div className="ds-row-item flex">
              <span className="ds-row-item__chip"><User aria-hidden="true" /></span>
              <span className="ds-row-item__text">
                <span className="ds-row-item__title">{userProfile.name || 'کاربر'}</span>
                <span className="ds-row-item__meta font-mono" dir="ltr">{userProfile.phoneNumber || userProfile.email}</span>
              </span>
            </div>
            <Button
              variant="ghost"
              type="button"
              id="account-logout-btn"
              aria-label="خروج از حساب"
              onClick={() => {
                soundFX.playSlash();
                onLogout();
              }}
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>خروج</span>
            </Button>
          </div>
        ) : null}
        {/* An expired session keeps the identity but needs a new sign-in. */}
        {!authToken ? (
          <Button variant="primary" type="button" onClick={onOpenAuthModal} className="w-full">
            <LogIn className="w-4 h-4" aria-hidden="true" />
            <span>{isLoggedIn ? 'ورود دوباره' : 'ورود یا ساخت حساب'}</span>
          </Button>
        ) : null}
      </Card>
    </section>

    {links}

    {isLoggedIn ? (
      <SubscriptionPanel
        userProfile={userProfile}
        onOpenPaymentModal={onOpenPaymentModal}
      />
    ) : null}

    {/* An admin's password is never set by a text message (ADR-051 §4). */}
    {isLoggedIn && authToken ? (
      <section aria-labelledby="settings-signin-title" className="space-y-2" id="settings-signin-section">
        <SectionHeader id="settings-signin-title" icon={<KeyRound aria-hidden="true" />} title="ورود و دستگاه‌ها" />
        <Card className="space-y-4">
          {userProfile.isAdmin ? null : (
            <div className="space-y-2">
              <p className="text-sm text-role-secondary leading-relaxed text-start">
                با کد پیامکی وارد می‌شوی. رمز اختیاری است، برای وقتی که پیامک نمی‌رسد.
              </p>
              <Button variant="ghost" type="button" id="account-set-password-btn" onClick={onSetPassword}>
                گذاشتن رمز تازه
              </Button>
            </div>
          )}
          <div className={userProfile.isAdmin ? 'space-y-2' : 'space-y-2 border-t border-standard pt-4'}>
            <p className="text-sm text-role-secondary leading-relaxed text-start">
              گوشی‌ات گم شده یا روی دستگاه دیگری وارد مانده‌ای؟ همهٔ دستگاه‌ها جز همین یکی از حساب خارج می‌شوند.
            </p>
            <Button
              variant="ghost"
              type="button"
              id="account-logout-others-btn"
              loading={leavingOthers}
              onClick={() => {
                setLeavingOthers(true);
                void onLogoutOthers().finally(() => setLeavingOthers(false));
              }}
            >
              خروج از دستگاه‌های دیگر
            </Button>
          </div>
        </Card>
      </section>
    ) : null}

    <section aria-labelledby="settings-privacy-title" className="space-y-2" id="settings-privacy-section">
      <SectionHeader id="settings-privacy-title" icon={<ShieldCheck aria-hidden="true" />} title="حریم خصوصی و داده‌ها" />
      <Card className="space-y-4">
        <div className="space-y-2">
          <p className="text-sm text-role-secondary leading-relaxed text-start">
            یک فایل JSON از همهٔ فصل‌ها، روزها، مرورها، اهداف و درس‌های خوانده‌ات، از دادهٔ همین دستگاه و بدون اینترنت.
          </p>
          <Button
            variant="ghost"
            type="button"
            id="settings-backup-json-btn"
            onClick={() => {
              downloadJsonExport(buildExportPayload({ ...(backup ?? { cycles: [], logs: [] }), bootcampProgress: readCachedProgressList() }));
              onShowToast?.('نسخهٔ پشتیبان آماده شد.', 'success');
            }}
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>دریافت نسخهٔ پشتیبان (JSON)</span>
          </Button>
        </div>
        {onResetData ? (
          <div className="space-y-2 border-t border-standard pt-4">
            <p className="text-sm text-role-secondary leading-relaxed text-start">
              همهٔ فصل‌ها، روزها، مرورها و اهداف برای همیشه پاک می‌شوند؛ حساب و گذرنامه می‌مانند.
            </p>
            <Button variant="danger-subtle" type="button" id="settings-reset-btn" onClick={onResetData}>
              <AlertTriangle className="w-4 h-4" aria-hidden="true" />
              <span>بازنشانی همهٔ داده‌ها</span>
            </Button>
          </div>
        ) : null}
        {isLoggedIn ? (
          <div className="border-t border-standard pt-4">
            <DeleteAccountPanel authToken={authToken} ownerId={userProfile.id} onDeleted={onLogout} onShowToast={onShowToast} />
          </div>
        ) : null}
      </Card>
    </section>
  </div>
);
};
