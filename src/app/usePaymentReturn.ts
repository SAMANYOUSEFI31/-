import { useCallback, useEffect, useRef, useState } from 'react';
import type { UserProfile } from '../../shared/types';
import { confirmPayment } from '../features/payment/confirmPayment';
import { readPendingPayment, readReturnedPayment } from '../features/payment/pendingPayment';
import type { ShowAppToast } from './useAppToasts';

/**
 * After the gateway (ADR-049). Two ways back:
 * - the gateway's return names the purchase in the address: the payment dialog opens on its result,
 *   after sign-in if the bank app came back in a browser without a session;
 * - the payer closed the bank page and opened the app later: the purchase remembered on this device
 *   is checked quietly, and only a confirmed one says something.
 */
export function usePaymentReturn(options: {
  isSignedIn: boolean;
  userProfile: UserProfile | null | undefined;
  setPaymentOpen: (open: boolean) => void;
  setAuthOpen: (open: boolean) => void;
  onUpgradeSuccess: (profile: UserProfile) => void;
  showToast: ShowAppToast;
}) {
  const { isSignedIn, userProfile, setPaymentOpen, setAuthOpen, onUpgradeSuccess, showToast } = options;
  // Read during the first render: the shell routing cleans the address in its first effect.
  const [returnedAuthority, setReturnedAuthority] = useState<string | null>(() =>
    typeof window === 'undefined' ? null : readReturnedPayment(window.location.search)
  );
  const closePayment = useCallback(() => {
    setPaymentOpen(false);
    setReturnedAuthority(null);
  }, [setPaymentOpen]);

  useEffect(() => {
    if (!returnedAuthority) return;
    if (isSignedIn) {
      setPaymentOpen(true);
      return;
    }
    showToast('برای دیدن نتیجهٔ پرداخت وارد حساب شو.', 'info');
    setAuthOpen(true);
  }, [returnedAuthority, isSignedIn, setPaymentOpen, setAuthOpen, showToast]);

  const quietlyCheckedRef = useRef<string | null>(null);
  useEffect(() => {
    if (returnedAuthority || !isSignedIn || !userProfile?.id) return;
    if (quietlyCheckedRef.current === userProfile.id) return;
    quietlyCheckedRef.current = userProfile.id;
    const authority = readPendingPayment(userProfile.id);
    if (!authority) return;
    void confirmPayment(authority, userProfile).then((result) => {
      if (result.status !== 'paid') return;
      onUpgradeSuccess(result.user);
      showToast('پرداختت تأیید شد و گذرنامهٔ فصل فعال است.', 'success');
    });
  }, [returnedAuthority, isSignedIn, userProfile, onUpgradeSuccess, showToast]);

  return { returnedAuthority, closePayment };
}
