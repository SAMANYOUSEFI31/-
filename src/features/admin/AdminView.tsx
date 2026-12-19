import React, { useState, useEffect, useRef } from 'react';
import { 
  AdminUserItem, 
  AdminSubscriptionItem, 
  AdminOverviewStats, 
  UserProfile,
  AdminSubTab,
  DisciplineKpis,
} from '../../../shared/types';
import { toPersianDigits, formatPersianToman } from '../../../shared/utils/numberUtils';
import { formatPersianDate } from '../../../shared/utils/dateUtils';
import { soundFX } from '../../utils/audioEffects';
import { readSessionToken } from '../../shared/auth/sessionTokenStore';
import { ResponsiveSubTabBar, SubTabItem } from '../../shared/components/layout/ResponsiveSubTabBar';
import {
  ShieldCheck,
  Users,
  Crown,
  CreditCard,
  Database,
  RefreshCw,
  CheckCircle2,
  AlertOctagon,
  Lock,
  Shield,
  Server,
  TrendingUp,
} from 'lucide-react';
import { ViewLoadingSkeleton } from '../../shared/components/feedback/ViewLoadingSkeleton';
import { AdminAnalyticsTab } from './components/AdminAnalyticsTab';
import { AdminUsersTab } from './components/AdminUsersTab';
import { AdminSubscriptionsTab } from './components/AdminSubscriptionsTab';

import { Button } from '../../design-system';
interface AdminViewProps {
  currentUser: UserProfile;
  authToken?: string | null;
  onBack?: () => void;
  onRefreshUserProfile?: () => void;
  onImpersonateUser?: (user: AdminUserItem) => void;
}

export const AdminView: React.FC<AdminViewProps> = ({ 
  currentUser, 
  authToken, 
  onBack, 
  onRefreshUserProfile,
  onImpersonateUser
}) => {
  const [stats, setStats] = useState<AdminOverviewStats | null>(null);
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [subscriptions, setSubscriptions] = useState<AdminSubscriptionItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCallerSuperAdmin, setIsCallerSuperAdmin] = useState(Boolean(currentUser?.isSuperAdmin));
  const [activeSubTab, setActiveSubTab] = useState<AdminSubTab>('analytics');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTier, setFilterTier] = useState<'all' | 'vip' | 'free'>('all');
  const [isUpdatingUser, setIsUpdatingUser] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionTone, setActionTone] = useState<'success' | 'error'>('success');
  const [loadError, setLoadError] = useState<string | null>(null);

  // Touch Swipe Gesture State
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);

  // New Test User Form state
  const [isCreateUserOpen, setIsCreateUserOpen] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserContact, setNewUserContact] = useState('');
  const [newUserTier, setNewUserTier] = useState<'free' | 'vip_samurai'>('free');
  const [newUserIsAdmin, setNewUserIsAdmin] = useState(false);
  const [isCreatingUser, setIsCreatingUser] = useState(false);

  const ADMIN_SUB_TABS: SubTabItem<AdminSubTab>[] = [
    {
      id: 'analytics',
      label: 'دیدگاه کلان رشد و سلامت',
      shortLabel: 'رشد',
      icon: TrendingUp,
      activeColor: 'text-role-primary'
    },
    {
      id: 'users',
      label: `مدیریت کاربران (${toPersianDigits(users.length)})`,
      shortLabel: 'کاربران',
      icon: Users,
      activeColor: 'text-role-primary'
    },
    {
      id: 'subscriptions',
      label: `تراکنش‌های مالی (${toPersianDigits(subscriptions.length)})`,
      shortLabel: 'تراکنش‌ها',
      icon: CreditCard,
      activeColor: 'text-role-primary'
    }
  ];

  // Automatic transition if retention was previously selected
  useEffect(() => {
    if ((activeSubTab as string) === 'retention') {
      setActiveSubTab('analytics');
    }
  }, [activeSubTab]);

  // Touch Gesture Handling for Smooth RTL Horizontal Swipe
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      touchStartXRef.current = e.touches[0].clientX;
      touchStartYRef.current = e.touches[0].clientY;
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || touchStartYRef.current === null) return;
    const touchEndX = e.changedTouches[0].clientX;
    const touchEndY = e.changedTouches[0].clientY;

    const deltaX = touchEndX - touchStartXRef.current;
    const deltaY = touchEndY - touchStartYRef.current;

    // Reset touch coordinates
    touchStartXRef.current = null;
    touchStartYRef.current = null;

    // Require predominantly horizontal motion with minimum 48px threshold
    if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) >= 48) {
      const tabOrder: AdminSubTab[] = ['analytics', 'users', 'subscriptions'];
      const currentIndex = tabOrder.indexOf(activeSubTab);

      // In RTL: swipe left (deltaX < 0) advances to next tab, swipe right (deltaX > 0) goes to previous
      if (deltaX < 0 && currentIndex < tabOrder.length - 1) {
        setActiveSubTab(tabOrder[currentIndex + 1]);
      } else if (deltaX > 0 && currentIndex > 0) {
        setActiveSubTab(tabOrder[currentIndex - 1]);
      }
    }
  };

  const getHeaders = () => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const token = authToken || readSessionToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
  };

  const fetchAdminData = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const headers = getHeaders();
      const [statsRes, usersRes, subsRes] = await Promise.all([
        fetch('/api/admin/stats', { headers }),
        fetch('/api/admin/users', { headers }),
        fetch('/api/admin/subscriptions', { headers })
      ]);

      let anyOk = false;
      if (statsRes.ok) {
        anyOk = true;
        const statsData = await statsRes.json();
        setStats(statsData.stats);
        if (typeof statsData.isCallerSuperAdmin === 'boolean') {
          setIsCallerSuperAdmin(statsData.isCallerSuperAdmin);
        }
      }
      if (usersRes.ok) {
        anyOk = true;
        const usersData = await usersRes.json();
        setUsers(usersData.users || []);
        if (typeof usersData.isCallerSuperAdmin === 'boolean') {
          setIsCallerSuperAdmin(usersData.isCallerSuperAdmin);
        }
      }
      if (subsRes.ok) {
        anyOk = true;
        const subsData = await subsRes.json();
        setSubscriptions(subsData.subscriptions || []);
      }
      if (!anyOk) {
        setLoadError('بارگذاری دادهٔ ادمین ناموفق بود. اتصال را بررسی کنید.');
      }
    } catch (err) {
      console.error('Failed to fetch admin data:', err);
      setLoadError('ارتباط با سرور برقرار نشد؛ لطفاً مجدداً تلاش نمایید.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAdminData();
  }, [authToken]);

  const handleCreateTestUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserName.trim()) return;

    setIsCreatingUser(true);
    setActionMessage(null);
    try {
      const isEmail = newUserContact.includes('@');
      const res = await fetch('/api/admin/users/create-test', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          name: newUserName.trim(),
          email: isEmail ? newUserContact.trim() : undefined,
          phoneNumber: !isEmail && newUserContact.trim() ? newUserContact.trim() : undefined,
          tier: newUserTier,
          isVip: newUserTier === 'vip_samurai',
          isAdmin: newUserIsAdmin
        })
      });
      const data = await res.json();
      if (res.ok) {
        soundFX.playCheck();
        setActionTone('success');
        setActionMessage(data.message || 'حساب کاربری آزمایشی با موفقیت ایجاد شد.');
        setNewUserName('');
        setNewUserContact('');
        setIsCreateUserOpen(false);
        await fetchAdminData();
      } else {
        setActionTone('error');
        setActionMessage(data.error || 'خطا در ساخت حساب تستی.');
      }
    } catch (err) {
      console.error('Create test user error:', err);
      setActionTone('error');
      setActionMessage('ارتباط با سرور برقرار نشد؛ لطفاً اتصال شبکه را بررسی کرده و مجدداً تلاش نمایید.');
    } finally {
      setIsCreatingUser(false);
    }
  };

  const handleUpdateUserTier = async (userId: string, targetTier: 'vip_samurai' | 'ronin_free', daysExtension = 90) => {
    setIsUpdatingUser(userId);
    setActionMessage(null);
    try {
      const isVip = targetTier === 'vip_samurai';
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify({
          tier: targetTier,
          isVip,
          daysExtension: isVip ? daysExtension : 0
        })
      });

      const data = await res.json().catch(() => null);
      if (res.ok) {
        soundFX.playCheck();
        setActionTone('success');
        setActionMessage(`وضعیت کاربر با موفقیت به ${isVip ? 'سامورایی ویژه VIP' : 'کاربر عادی'} تغییر یافت.`);
        await fetchAdminData();
        if (onRefreshUserProfile) {
          onRefreshUserProfile();
        }
      } else {
        setActionTone('error');
        setActionMessage(data?.messageFa || data?.error || 'خطا در به‌روزرسانی وضعیت کاربر.');
      }
    } catch (err) {
      console.error('Admin update user error:', err);
      setActionTone('error');
      setActionMessage('ارتباط با سرور برقرار نشد؛ لطفاً اتصال شبکه را بررسی کرده و مجدداً تلاش نمایید.');
    } finally {
      setIsUpdatingUser(null);
    }
  };

  const handleToggleAdminStatus = async (userId: string, currentAdminStatus: boolean) => {
    setIsUpdatingUser(userId);
    setActionMessage(null);
    try {
      const newAdminStatus = !currentAdminStatus;
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify({
          isAdmin: newAdminStatus
        })
      });

      const data = await res.json().catch(() => null);
      if (res.ok) {
        soundFX.playCheck();
        setActionTone('success');
        setActionMessage(`نقش کاربری با موفقیت به ${newAdminStatus ? 'مدیر سامانه' : 'کاربر عادی'} تغییر یافت.`);
        await fetchAdminData();
        if (onRefreshUserProfile) {
          onRefreshUserProfile();
        }
      } else {
        setActionTone('error');
        setActionMessage(data?.messageFa || data?.error || 'خطا در تغییر سطح دسترسی کاربر.');
      }
    } catch (err) {
      console.error('Admin toggle status error:', err);
      setActionTone('error');
      setActionMessage('ارتباط با سرور برقرار نشد؛ لطفاً اتصال شبکه را بررسی کرده و مجدداً تلاش نمایید.');
    } finally {
      setIsUpdatingUser(null);
    }
  };

  const [isCopiedReport, setIsCopiedReport] = useState(false);
  const [analyticsTimeRange, setAnalyticsTimeRange] = useState<'7d' | '30d' | '90d' | '1y' | 'all'>('30d');
  const [disciplineKpis, setDisciplineKpis] = useState<DisciplineKpis | null>(null);
  const [disciplineKpisLoading, setDisciplineKpisLoading] = useState(false);
  const [disciplineKpisError, setDisciplineKpisError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const loadKpis = async () => {
      setDisciplineKpisLoading(true);
      setDisciplineKpisError(null);
      try {
        const headers = getHeaders();
        const res = await fetch(
          `/api/admin/discipline-kpis?range=${encodeURIComponent(analyticsTimeRange)}`,
          { headers }
        );
        if (!res.ok) {
          if (!cancelled) {
            setDisciplineKpis(null);
            setDisciplineKpisError('بارگذاری شاخص‌های حلقه ناموفق بود.');
          }
          return;
        }
        const data = await res.json();
        if (!cancelled) {
          setDisciplineKpis(data.kpis || null);
        }
      } catch {
        if (!cancelled) {
          setDisciplineKpis(null);
          setDisciplineKpisError('ارتباط با سرور برای شاخص‌های حلقه برقرار نشد.');
        }
      } finally {
        if (!cancelled) setDisciplineKpisLoading(false);
      }
    };
    void loadKpis();
    return () => {
      cancelled = true;
    };
    // getHeaders closes over authToken; re-fetch when range or token changes
  }, [analyticsTimeRange, authToken]);

  // Macro Timeframe & Comparative Analytics (Signups vs VIP Conversions & Revenue)
  const macroAnalytics = React.useMemo(() => {
    const now = new Date();
    const MS_PER_DAY = 24 * 60 * 60 * 1000;

    let daysLimit = 30;
    if (analyticsTimeRange === '7d') daysLimit = 7;
    else if (analyticsTimeRange === '30d') daysLimit = 30;
    else if (analyticsTimeRange === '90d') daysLimit = 90;
    else if (analyticsTimeRange === '1y') daysLimit = 365;
    else if (analyticsTimeRange === 'all') daysLimit = 0; // all time

    const filterByDate = (dateIsoStr?: string | null) => {
      if (!dateIsoStr) return false;
      if (daysLimit === 0) return true;
      const itemTime = new Date(dateIsoStr).getTime();
      return (now.getTime() - itemTime) <= (daysLimit * MS_PER_DAY);
    };

    const windowUsers = users.filter(u => filterByDate(u.createdAt));
    const windowSubs = subscriptions.filter(s => filterByDate(s.createdAt) && s.status === 'SUCCESS');
    
    const windowSignups = windowUsers.length;
    const windowVips = windowUsers.filter(u => u.isVip).length;
    const windowRevenue = windowSubs.reduce((sum, s) => sum + (s.amount || 0), 0);
    const windowConversionRate = windowSignups > 0 ? Number(((windowVips / windowSignups) * 100).toFixed(1)) : 0;
    const windowAOV = windowSubs.length > 0 ? Math.round(windowRevenue / windowSubs.length) : (windowVips > 0 ? Math.round(windowRevenue / windowVips) : 0);
    const windowActiveUsers = windowUsers.filter(u => (u.logsCount || 0) > 0).length;

    // Generate Comparative Buckets (Signups vs VIP Conversions vs Revenue)
    interface Bucket {
      key: string;
      label: string;
      subLabel?: string;
      signups: number;
      vipConversions: number;
      revenue: number;
      conversionRate: number;
      isCurrentPeriod?: boolean;
    }

    const buckets: Bucket[] = [];

    if (analyticsTimeRange === '7d') {
      const weekDayNames = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنج‌شنبه', 'جمعه', 'شنبه'];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        const iso = d.toISOString().split('T')[0];
        const dayLabel = i === 0 ? 'امروز' : i === 1 ? 'دیروز' : weekDayNames[d.getDay()];
        
        const bUsers = users.filter(u => u.createdAt && u.createdAt.split('T')[0] === iso);
        const bSubs = subscriptions.filter(s => s.createdAt && s.createdAt.split('T')[0] === iso && s.status === 'SUCCESS');
        const signups = bUsers.length;
        const vipConversions = bUsers.filter(u => u.isVip).length || bSubs.length;
        const revenue = bSubs.reduce((sum, s) => sum + (s.amount || 0), 0);
        const conversionRate = signups > 0 ? Math.round((vipConversions / signups) * 100) : (vipConversions > 0 ? 100 : 0);

        buckets.push({
          key: iso,
          label: dayLabel,
          subLabel: formatPersianDate(iso, { short: true }),
          signups,
          vipConversions,
          revenue,
          conversionRate,
          isCurrentPeriod: i === 0
        });
      }
    } else if (analyticsTimeRange === '30d') {
      // 10 intervals of 3 days
      const bucketSizeDays = 3;
      const numBuckets = 10;
      for (let b = numBuckets - 1; b >= 0; b--) {
        const startDayOffset = (b + 1) * bucketSizeDays - 1;
        const endDayOffset = b * bucketSizeDays;
        
        const dStart = new Date(now);
        dStart.setDate(dStart.getDate() - startDayOffset);
        const dEnd = new Date(now);
        dEnd.setDate(dEnd.getDate() - endDayOffset);

        const isoStart = dStart.toISOString().split('T')[0];
        const isoEnd = dEnd.toISOString().split('T')[0];

        const bUsers = users.filter(u => {
          if (!u.createdAt) return false;
          const uIso = u.createdAt.split('T')[0];
          return uIso >= isoStart && uIso <= isoEnd;
        });
        const bSubs = subscriptions.filter(s => {
          if (!s.createdAt || s.status !== 'SUCCESS') return false;
          const sIso = s.createdAt.split('T')[0];
          return sIso >= isoStart && sIso <= isoEnd;
        });

        const signups = bUsers.length;
        const vipConversions = bUsers.filter(u => u.isVip).length || bSubs.length;
        const revenue = bSubs.reduce((sum, s) => sum + (s.amount || 0), 0);
        const conversionRate = signups > 0 ? Math.round((vipConversions / signups) * 100) : (vipConversions > 0 ? 100 : 0);

        buckets.push({
          key: `3d-${b}`,
          label: b === 0 ? '۳ روز اخیر' : `${toPersianDigits((b * 3) + 1)}-${toPersianDigits((b + 1) * 3)} روز پیش`,
          subLabel: `${formatPersianDate(isoStart, { short: true })}`,
          signups,
          vipConversions,
          revenue,
          conversionRate,
          isCurrentPeriod: b === 0
        });
      }
    } else if (analyticsTimeRange === '90d') {
      // 12 weekly intervals
      const numBuckets = 12;
      for (let b = numBuckets - 1; b >= 0; b--) {
        const startDayOffset = (b + 1) * 7 - 1;
        const endDayOffset = b * 7;
        
        const dStart = new Date(now);
        dStart.setDate(dStart.getDate() - startDayOffset);
        const dEnd = new Date(now);
        dEnd.setDate(dEnd.getDate() - endDayOffset);

        const isoStart = dStart.toISOString().split('T')[0];
        const isoEnd = dEnd.toISOString().split('T')[0];

        const bUsers = users.filter(u => {
          if (!u.createdAt) return false;
          const uIso = u.createdAt.split('T')[0];
          return uIso >= isoStart && uIso <= isoEnd;
        });
        const bSubs = subscriptions.filter(s => {
          if (!s.createdAt || s.status !== 'SUCCESS') return false;
          const sIso = s.createdAt.split('T')[0];
          return sIso >= isoStart && sIso <= isoEnd;
        });

        const signups = bUsers.length;
        const vipConversions = bUsers.filter(u => u.isVip).length || bSubs.length;
        const revenue = bSubs.reduce((sum, s) => sum + (s.amount || 0), 0);
        const conversionRate = signups > 0 ? Math.round((vipConversions / signups) * 100) : (vipConversions > 0 ? 100 : 0);

        buckets.push({
          key: `w-${b}`,
          label: b === 0 ? 'هفته جاری' : `هفته ${toPersianDigits(numBuckets - b)}`,
          subLabel: formatPersianDate(isoStart, { short: true }),
          signups,
          vipConversions,
          revenue,
          conversionRate,
          isCurrentPeriod: b === 0
        });
      }
    } else {
      // 12 periodic / monthly intervals for 1y and all
      const numBuckets = 12;
      for (let b = numBuckets - 1; b >= 0; b--) {
        const startDayOffset = (b + 1) * 30 - 1;
        const endDayOffset = b * 30;
        
        const dStart = new Date(now);
        dStart.setDate(dStart.getDate() - startDayOffset);
        const dEnd = new Date(now);
        dEnd.setDate(dEnd.getDate() - endDayOffset);

        const isoStart = dStart.toISOString().split('T')[0];
        const isoEnd = dEnd.toISOString().split('T')[0];

        const bUsers = users.filter(u => {
          if (!u.createdAt) return false;
          const uIso = u.createdAt.split('T')[0];
          return uIso >= isoStart && uIso <= isoEnd;
        });
        const bSubs = subscriptions.filter(s => {
          if (!s.createdAt || s.status !== 'SUCCESS') return false;
          const sIso = s.createdAt.split('T')[0];
          return sIso >= isoStart && sIso <= isoEnd;
        });

        const signups = bUsers.length;
        const vipConversions = bUsers.filter(u => u.isVip).length || bSubs.length;
        const revenue = bSubs.reduce((sum, s) => sum + (s.amount || 0), 0);
        const conversionRate = signups > 0 ? Math.round((vipConversions / signups) * 100) : (vipConversions > 0 ? 100 : 0);

        buckets.push({
          key: `m-${b}`,
          label: b === 0 ? 'ماه جاری' : `ماه ${toPersianDigits(numBuckets - b)}`,
          subLabel: formatPersianDate(isoStart, { short: true }),
          signups,
          vipConversions,
          revenue,
          conversionRate,
          isCurrentPeriod: b === 0
        });
      }
    }

    const maxBucketSignups = Math.max(1, ...buckets.map(b => b.signups));
    const maxBucketVips = Math.max(1, ...buckets.map(b => b.vipConversions));
    const maxBucketVolume = Math.max(1, maxBucketSignups, maxBucketVips);

    return {
      windowSignups,
      windowVips,
      windowRevenue,
      windowConversionRate,
      windowAOV,
      windowActiveUsers,
      buckets,
      maxBucketVolume
    };
  }, [users, subscriptions, analyticsTimeRange]);

  // Comprehensive Excel/CSV Exporter (UTF-8 with BOM for Excel Persian Compatibility)
  const handleExportComprehensiveCSV = (type: 'users' | 'subscriptions') => {
    try {
      let csvContent = '';
      let fileName = '';

      if (type === 'users') {
        const headers = [
          'شناسه کاربر',
          'نام و نام خانوادگی',
          'شماره موبایل',
          'ایمیل',
          'سطح دسترسی',
          'وضعیت اشتراک',
          'طرح',
          'تاریخ ثبت‌نام (شمسی)',
          'تاریخ ثبت‌نام (میلادی)',
          'تاریخ انقضای VIP (شمسی)',
          'روزهای باقیمانده VIP',
          'تعداد روزهای نبرد (Logs)',
          'تعداد چرخه‌ها',
          'تعداد تراکنش‌های پرداخت'
        ];

        const rows = users.map(u => {
          const role = u.isSuperAdmin ? 'سوپر ادمین (فرمانده ارشد)' : u.isAdmin ? 'مدیر سامانه' : 'کاربر عادی';
          const tierLabel = u.isVip ? 'سامورایی ویژه (VIP)' : 'رونین عادی (رایگان)';
          const jalaliCreated = u.createdAt ? formatPersianDate(u.createdAt.split('T')[0]) : '---';
          const isoCreated = u.createdAt || '---';
          const jalaliExpires = u.vipExpiresAt ? formatPersianDate(u.vipExpiresAt.split('T')[0]) : (u.isVip ? 'نامحدود' : 'ندارد');
          
          let remainingDays = '0';
          if (u.vipExpiresAt) {
            const diff = Math.ceil((new Date(u.vipExpiresAt).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
            remainingDays = diff > 0 ? String(diff) : 'منقضی‌شده';
          } else if (u.isVip) {
            remainingDays = 'نامحدود';
          }

          const userSubsCount = subscriptions.filter(s => s.userId === u.id && s.status === 'SUCCESS').length;

          return [
            `"${u.id}"`,
            `"${(u.name || 'بدون نام').replace(/"/g, '""')}"`,
            `"${u.phoneNumber || '---'}"`,
            `"${u.email || '---'}"`,
            `"${role}"`,
            `"${tierLabel}"`,
            `"${u.tier}"`,
            `"${jalaliCreated}"`,
            `"${isoCreated}"`,
            `"${jalaliExpires}"`,
            `"${remainingDays}"`,
            `"${u.logsCount || 0}"`,
            `"${u.cyclesCount || 0}"`,
            `"${userSubsCount}"`
          ].join(',');
        });

        csvContent = '\uFEFF' + headers.join(',') + '\n' + rows.join('\n');
        fileName = `bushido-users-report-${analyticsTimeRange}-${new Date().toISOString().split('T')[0]}.csv`;
      } else if (type === 'subscriptions') {
        const headers = [
          'شناسه تراکنش',
          'کاربر',
          'شناسه کاربر',
          'پلن / پکیج',
          'مبلغ (تومان)',
          'وضعیت پرداخت',
          'کد پیگیری زرین‌پال / مرجع',
          'درگاه پرداخت',
          'تاریخ پرداخت (شمسی)',
          'تاریخ و ساعت (میلادی)'
        ];

        const rows = subscriptions.map(s => {
          const jalaliDate = s.createdAt ? formatPersianDate(s.createdAt.split('T')[0]) : '---';
          const statusFa = s.status === 'SUCCESS' ? 'موفق' : s.status === 'FAILED' ? 'ناموفق' : 'در انتظار';
          const planTitle = s.planId === 'samurai_quarterly' ? '۳ ماهه فصلی' : s.planId === 'samurai_monthly' ? '۱ ماهه' : s.planId === 'samurai_annual' ? '۱ ساله' : 'ویژه VIP';
          const matchedUser = users.find(u => u.id === s.userId);
          const userName = matchedUser?.name || 'کاربر';

          return [
            `"${s.id}"`,
            `"${userName.replace(/"/g, '""')}"`,
            `"${s.userId}"`,
            `"${planTitle}"`,
            `"${s.amount}"`,
            `"${statusFa}"`,
            `"${s.refId || s.authority || '---'}"`,
            `"زرین‌پال"`,
            `"${jalaliDate}"`,
            `"${s.createdAt || '---'}"`
          ].join(',');
        });

        csvContent = '\uFEFF' + headers.join(',') + '\n' + rows.join('\n');
        fileName = `bushido-subscriptions-audit-${new Date().toISOString().split('T')[0]}.csv`;
      }

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      link.setAttribute('download', fileName);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      soundFX.playCheck();
      setActionMessage(`فایل اکسل/CSV جامع (${fileName}) با موفقیت دانلود گردید.`);
    } catch (err) {
      console.error('Export error:', err);
      setActionMessage('ایجاد فایل گزارش اکسل ناموفق بود؛ لطفاً دسترسی مرورگر را بررسی کرده و مجدداً امتحان نمایید.');
    }
  };

  // Phase 2: Derive Cohort Lifecycle Data
  const cohortData = React.useMemo(() => {
    const now = new Date().getTime();
    const MS_PER_DAY = 24 * 60 * 60 * 1000;

    const newUsers = users.filter(u => (now - new Date(u.createdAt).getTime()) <= 7 * MS_PER_DAY);
    const middleUsers = users.filter(u => {
      const diff = now - new Date(u.createdAt).getTime();
      return diff > 7 * MS_PER_DAY && diff <= 30 * MS_PER_DAY;
    });
    const veteranUsers = users.filter(u => (now - new Date(u.createdAt).getTime()) > 30 * MS_PER_DAY);

    const calcActiveRate = (arr: AdminUserItem[]) => {
      if (arr.length === 0) return 0;
      const active = arr.filter(u => (u.logsCount || 0) > 0).length;
      return Math.round((active / arr.length) * 100);
    };

    return {
      newbies: {
        count: newUsers.length,
        activeRate: calcActiveRate(newUsers),
        vipCount: newUsers.filter(u => u.isVip).length
      },
      settled: {
        count: middleUsers.length,
        activeRate: calcActiveRate(middleUsers),
        vipCount: middleUsers.filter(u => u.isVip).length
      },
      veterans: {
        count: veteranUsers.length,
        activeRate: calcActiveRate(veteranUsers),
        vipCount: veteranUsers.filter(u => u.isVip).length
      }
    };
  }, [users]);

  // Copy Executive KPI Summary Report for Product Manager / Management
  const handleCopyExecutiveSummary = () => {
    const vipCount = users.filter(u => u.isVip).length;
    const conversionRate = users.length > 0 ? ((vipCount / users.length) * 100).toFixed(1) : '۰';
    const totalRev = stats?.totalRevenueToman || 0;
    const successfulSubs = subscriptions.filter(s => s.status === 'SUCCESS').length;
    const activeUsersCount = users.filter(u => (u.logsCount || 0) > 0).length;
    const activeRate = users.length > 0 ? ((activeUsersCount / users.length) * 100).toFixed(0) : '۰';

    const report = `گزارش تحلیلی و عملکرد سیستم دیسیپلین بوشیدو
بازه زمانی گزارش: ${analyticsTimeRange === '7d' ? '۷ روز اخیر' : analyticsTimeRange === '30d' ? '۳۰ روز اخیر' : analyticsTimeRange === '90d' ? '۹۰ روز اخیر (فصل)' : analyticsTimeRange === '1y' ? '۱ سال اخیر' : 'کل تاریخچه'}
تاریخ صدور: ${new Date().toLocaleDateString('fa-IR')}
------------------------------------------------
کل جنگجویان ثبت‌نامی در بازه: ${toPersianDigits(macroAnalytics.windowSignups)} نفر
خریداران اشتراک سامورایی VIP در بازه: ${toPersianDigits(macroAnalytics.windowVips)} نفر
نرخ تبدیل به VIP: ${toPersianDigits(macroAnalytics.windowConversionRate)}٪
کل درآمد محقق‌شده در بازه: ${formatPersianToman(macroAnalytics.windowRevenue)}
میانگین ارزش هر مشترک: ${formatPersianToman(macroAnalytics.windowAOV)}
تراکنش‌های موفق بانکی کل: ${toPersianDigits(successfulSubs)} فقره
کاربران فعال کل: ${toPersianDigits(activeUsersCount)} نفر (${toPersianDigits(activeRate)}٪)
------------------------------------------------
کوهورت تازه پیوسته (<۷ روز): ${toPersianDigits(cohortData.newbies.count)} نفر (فعالیت: ${toPersianDigits(cohortData.newbies.activeRate)}٪)
کوهورت مستقر (۷ تا ۳۰ روز): ${toPersianDigits(cohortData.settled.count)} نفر (فعالیت: ${toPersianDigits(cohortData.settled.activeRate)}٪)
کوهورت کهنه‌سرباز (>۳۰ روز): ${toPersianDigits(cohortData.veterans.count)} نفر (فعالیت: ${toPersianDigits(cohortData.veterans.activeRate)}٪)
`;

    navigator.clipboard.writeText(report).then(() => {
      setIsCopiedReport(true);
      soundFX.playCheck();
      setTimeout(() => setIsCopiedReport(false), 3000);
    }).catch(err => {
      console.error('Copy report error:', err);
    });
  };

  const filteredUsers = users.filter(u => {
    const matchesSearch = 
      (u.name && u.name.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (u.email && u.email.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (u.phoneNumber && u.phoneNumber.includes(searchQuery)) ||
      u.id.includes(searchQuery);

    if (!matchesSearch) return false;

    if (filterTier === 'vip') return u.isVip;
    if (filterTier === 'free') return !u.isVip;
    return true;
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-200 w-full layout-view-wide" dir="rtl">
      
      {/* Top Header Card */}
      <div className="surface-z1 border-standard radius-overlay p-5 sm:p-7 shadow-raised">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 radius-control surface-z2 border-standard flex items-center justify-center text-role-primary shadow-raised">
              <ShieldCheck className="w-6 h-6 text-role-primary" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl font-bold text-role-primary tracking-tight">
                  مدیریت کاربران
                </h1>
                <span className="surface-z2 text-role-secondary border-standard text-xs font-bold px-2 py-0.5 radius-control-sm">
                  پنل ادمین
                </span>
                {isCallerSuperAdmin ? (
                  <span className="inline-flex items-center gap-1 bg-neutral-subtle text-role-primary border-standard text-xs font-bold px-2 py-0.5 radius-control-sm">
                    <Crown className="w-3 h-3 text-role-secondary" aria-hidden="true" />
                    <span>سطح دسترسی: سوپر ادمین (فرمانده کل)</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 bg-neutral-subtle text-role-primary border-standard text-xs font-bold px-2 py-0.5 radius-control-sm">
                    <Shield className="w-3 h-3 text-role-secondary" aria-hidden="true" />
                    <span>سطح دسترسی: مدیر عملیاتی (حفاظت از مدیران فعال است)</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-role-secondary mt-0.5">
                {isCallerSuperAdmin
                  ? 'اختیارات کامل نظارت، انتصاب و عزل مدیران، مدیریت چرخه‌ها و تراکنش‌های بانکی'
                  : 'نظارت و مدیریت کاربران عادی (حساب مدیران سامانه دارای مصونیت کامل است)'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            {onBack && (
              <Button variant="secondary"
                onClick={onBack}
                className="px-4 py-2 radius-control text-xs font-bold flex items-center gap-2 focus-ring-tactical"
              >
                <span>بازگشت به تنظیمات</span>
              </Button>
            )}
            <div className="surface-z0 border-standard px-3 py-2 radius-control text-xs flex items-center gap-2 text-role-secondary">
              <Server className="w-3.5 h-3.5 text-success" />
              <span className="text-xs font-mono text-success">
                {stats?.databaseMode || 'PostgreSQL'}
              </span>
            </div>
            <Button variant="secondary"
              onClick={fetchAdminData}
              disabled={isLoading}
              className="px-4 py-2 radius-control text-xs font-bold flex items-center gap-2 focus-ring-tactical"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>به‌روزرسانی</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Load Error Banner */}
      {loadError && (
        <div
          role="alert"
          aria-live="assertive"
          className="bg-danger-subtle border border-danger-subtle text-danger px-4 py-3 radius-container text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-in fade-in"
        >
          <div className="flex items-center gap-2">
            <AlertOctagon className="w-4 h-4 text-danger shrink-0" aria-hidden="true" />
            <span>{loadError}</span>
          </div>
          <Button variant="secondary"
            type="button"
            onClick={fetchAdminData}
            disabled={isLoading}
            className="px-3 py-2 radius-control text-xs font-bold whitespace-nowrap focus-ring-tactical"
          >
            تلاش مجدد
          </Button>
        </div>
      )}

      {/* Action Notification Message */}
      {actionMessage && (
        <div
          role="status"
          aria-live="polite"
          className={`px-4 py-3 radius-container text-xs flex items-center justify-between animate-in fade-in ${
            actionTone === 'error'
              ? 'bg-danger-subtle border border-danger-subtle text-danger'
              : 'bg-success-subtle border border-success-subtle text-success'
          }`}
        >
          <div className="flex items-center gap-2">
            {actionTone === 'error' ? (
              <AlertOctagon className="w-4 h-4 text-danger shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
            )}
            <span>{actionMessage}</span>
          </div>
          <Button variant="ghost" 
            type="button"
            onClick={() => setActionMessage(null)}
            className={`p-1 radius-control-sm font-bold text-xs ${
              actionTone === 'error' ? 'text-danger' : 'text-success'
            }`}
          >
            ✕
          </Button>
        </div>
      )}

      {isLoading && !stats && users.length === 0 && !loadError ? (
        <ViewLoadingSkeleton title="در حال بارگذاری پنل مدیریت…" />
      ) : (
      <>
      {/* Overview Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Total Users */}
        <div className="surface-z1 border-standard radius-container p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-role-secondary text-xs font-semibold">
            <span>کل جنگجویان ثبت‌شده</span>
            <Users className="w-4 h-4 text-role-muted" aria-hidden="true" />
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold text-role-primary font-mono">
              {toPersianDigits(stats?.totalUsers ?? users.length ?? 0)}
            </span>
            <span className="text-xs text-role-muted ms-2">کاربر</span>
          </div>
        </div>

        {/* Total VIPs */}
        <div className="surface-z1 border-standard radius-container p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-role-secondary text-xs font-semibold">
            <span>اشتراک‌های فعال VIP</span>
            <Crown className="w-4 h-4 text-reward" aria-hidden="true" />
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold text-role-primary font-mono">
              {toPersianDigits(stats?.totalVipUsers || users.filter(u => u.isVip).length || 0)}
            </span>
            <span className="text-xs text-role-muted ms-2">سامورایی VIP</span>
          </div>
        </div>

        {/* Revenue */}
        <div className="surface-z1 border-standard radius-container p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-role-secondary text-xs font-semibold">
            <span>درآمد کل اشتراک‌ها</span>
            <CreditCard className="w-4 h-4 text-role-muted" aria-hidden="true" />
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold text-role-primary font-mono">
              {formatPersianToman(stats?.totalRevenueToman || 0)}
            </span>
          </div>
        </div>

        {/* Cycles & Logs */}
        <div className="surface-z1 border-standard radius-container p-4 sm:p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-role-secondary text-xs font-semibold">
            <span>چرخه‌ها و روزهای ثبت‌شده</span>
            <Database className="w-4 h-4 text-role-muted" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-role-primary font-mono">
              {toPersianDigits(stats?.totalCycles ?? 0)}
            </span>
            <span className="text-xs text-role-muted">چرخه /</span>
            <span className="text-lg font-bold text-role-secondary font-mono">
              {toPersianDigits(stats?.totalDailyLogs ?? 0)}
            </span>
            <span className="text-xs text-role-muted">روز نبرد</span>
          </div>
        </div>
      </div>

      {/* Navigation Sub-Tabs (Responsive Ergonomic Bar) */}
      <ResponsiveSubTabBar<AdminSubTab>
        tabs={ADMIN_SUB_TABS}
        activeTab={activeSubTab}
        onSelectTab={setActiveSubTab}
        layoutId="activeAdminSubTabIndicator"
      />

      {/* SUB-TABS CONTENT CONTAINER (With Touch Swipe Gestures) */}
      <div 
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="space-y-4 touch-pan-y"
      >
        {/* SUB-TAB 1: GROWTH & PRODUCT ANALYTICS */}
        {activeSubTab === 'analytics' && (
          <AdminAnalyticsTab
            stats={stats}
            users={users}
            analyticsTimeRange={analyticsTimeRange}
            setAnalyticsTimeRange={setAnalyticsTimeRange}
            macroAnalytics={macroAnalytics}
            cohortData={cohortData}
            isCopiedReport={isCopiedReport}
            handleCopyExecutiveSummary={handleCopyExecutiveSummary}
            handleExportComprehensiveCSV={handleExportComprehensiveCSV}
            disciplineKpis={disciplineKpis}
            disciplineKpisLoading={disciplineKpisLoading}
            disciplineKpisError={disciplineKpisError}
          />
        )}

        {/* SUB-TAB 2: USERS MANAGEMENT */}
        {activeSubTab === 'users' && (
          <AdminUsersTab
            currentUser={currentUser}
            users={users}
            filteredUsers={filteredUsers}
            isCallerSuperAdmin={isCallerSuperAdmin}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            filterTier={filterTier}
            setFilterTier={setFilterTier}
            isCreateUserOpen={isCreateUserOpen}
            setIsCreateUserOpen={setIsCreateUserOpen}
            newUserName={newUserName}
            setNewUserName={setNewUserName}
            newUserContact={newUserContact}
            setNewUserContact={setNewUserContact}
            newUserTier={newUserTier}
            setNewUserTier={setNewUserTier}
            newUserIsAdmin={newUserIsAdmin}
            setNewUserIsAdmin={setNewUserIsAdmin}
            isCreatingUser={isCreatingUser}
            isUpdatingUser={isUpdatingUser}
            handleCreateTestUser={handleCreateTestUser}
            handleExportComprehensiveCSV={handleExportComprehensiveCSV}
            handleUpdateUserTier={handleUpdateUserTier}
            handleToggleAdminStatus={handleToggleAdminStatus}
            onImpersonateUser={onImpersonateUser}
          />
        )}

        {/* SUB-TAB 3: SUBSCRIPTIONS & TRANSACTIONS AUDIT */}
        {activeSubTab === 'subscriptions' && (
          <AdminSubscriptionsTab
            subscriptions={subscriptions}
            handleExportComprehensiveCSV={handleExportComprehensiveCSV}
          />
        )}
      </div>

      {/* Diagnostic & Infrastructure Footer Bar */}
      <div className="surface-z0 border-standard radius-container p-3 sm:p-4 text-xs flex flex-col sm:flex-row items-center justify-between gap-3 text-role-muted">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Server className="w-3.5 h-3.5 text-success" />
            <span>پایگاه داده:</span>
            <span className="font-mono text-role-primary font-bold">{stats?.databaseMode || 'PostgreSQL'}</span>
          </div>
          <span className="text-role-muted">•</span>
          <div className="flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-role-muted" />
            <span>احراز هویت:</span>
            <span className="font-mono text-role-primary">JWT + OTP</span>
          </div>
        </div>

        <div className="text-xs text-role-muted">
          سیستم مدیریت هوشمند دیسیپلین بوشیدو • نگارش ۱.۰.۱
        </div>
      </div>
      </>
      )}

    </div>
  );
};
