import { getPlanById } from '../../../shared/config/plans';
import { holdsPass, passEndsAt } from './adminPass';
import React, { useState, useEffect, useRef } from 'react';
import { 
  AdminUserItem, 
  AdminSubscriptionItem, 
  AdminCohort,
  AdminGrowth,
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

import { Button, Card, PageHeader } from '../../design-system';
/** Rows per list page on screen, and per request while exporting (the server caps a page at 500). */
const ADMIN_LIST_PAGE = 50;
const ADMIN_EXPORT_PAGE = 500;
const EMPTY_TOTALS: AdminGrowth['totals'] = {
  count: 0, active: 0, passHolders: 0, steady: 0, transactions: 0, paidTransactions: 0,
};

/** Offset pages can repeat a row when a new one arrives in between; keep the first copy. */
function appendNew<T extends { id: string }>(prev: T[], next: T[]): T[] {
  const seen = new Set(prev.map((r) => r.id));
  return [...prev, ...next.filter((r) => !seen.has(r.id))];
}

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
  const [usersTotal, setUsersTotal] = useState(0);
  const [subscriptionsTotal, setSubscriptionsTotal] = useState(0);
  const [growth, setGrowth] = useState<AdminGrowth | null>(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isCallerSuperAdmin, setIsCallerSuperAdmin] = useState(Boolean(currentUser?.isSuperAdmin));
  const [activeSubTab, setActiveSubTab] = useState<AdminSubTab>('analytics');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filterPass, setFilterPass] = useState<'all' | 'pass' | 'none'>('all');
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
  const [newUserPass, setNewUserPass] = useState<'none' | 'pass'>('none');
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
      label: `مدیریت کاربران (${toPersianDigits(growth?.totals.count ?? 0)})`,
      shortLabel: 'کاربران',
      icon: Users,
      activeColor: 'text-role-primary'
    },
    {
      id: 'subscriptions',
      label: `تراکنش‌های مالی (${toPersianDigits(subscriptionsTotal)})`,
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

  /** One page of a list. The server searches, filters and counts; the browser never holds every row. */
  const fetchPage = async (list: 'users' | 'subscriptions', offset: number, limit: number, query = '') => {
    const res = await fetch(`/api/admin/${list}?limit=${limit}&offset=${offset}${query}`, { headers: getHeaders() });
    if (!res.ok) throw new Error(`admin ${list}: ${res.status}`);
    const data = await res.json();
    return { items: data[list] || [], total: data.total ?? 0 };
  };

  const usersQuery = `&q=${encodeURIComponent(debouncedSearch)}&pass=${filterPass}`;
  const usersRequestRef = useRef(0);

  const loadUsers = async (offset: number, limit = ADMIN_LIST_PAGE) => {
    const request = ++usersRequestRef.current;
    const page = await fetchPage('users', offset, limit, usersQuery);
    if (request !== usersRequestRef.current) return; // a newer search or filter answered
    setUsers((prev) => (offset === 0 ? page.items : appendNew(prev, page.items)));
    setUsersTotal(page.total);
  };

  const loadSubscriptions = async (offset: number) => {
    const page = await fetchPage('subscriptions', offset, ADMIN_LIST_PAGE);
    setSubscriptions((prev) => (offset === 0 ? page.items : appendNew(prev, page.items)));
    setSubscriptionsTotal(page.total);
  };

  const loadMore = async (list: 'users' | 'subscriptions') => {
    setIsLoadingMore(true);
    try {
      await (list === 'users' ? loadUsers(users.length) : loadSubscriptions(subscriptions.length));
    } catch {
      setActionTone('error');
      setActionMessage('ادامهٔ فهرست بارگذاری نشد؛ دوباره امتحان کنید.');
    } finally {
      setIsLoadingMore(false);
    }
  };

  const fetchAdminData = async () => {
    setIsLoading(true);
    setLoadError(null);
    const loadStats = async () => {
      const res = await fetch('/api/admin/stats', { headers: getHeaders() });
      if (!res.ok) throw new Error(`admin stats: ${res.status}`);
      const data = await res.json();
      setStats(data.stats);
      if (typeof data.isCallerSuperAdmin === 'boolean') setIsCallerSuperAdmin(data.isCallerSuperAdmin);
    };
    const results = await Promise.allSettled([
      loadStats(),
      // After an action the list keeps its length, so the row just changed stays on screen.
      loadUsers(0, Math.min(ADMIN_EXPORT_PAGE, Math.max(ADMIN_LIST_PAGE, users.length))),
      loadSubscriptions(0),
    ]);
    // One failed part must not look like «no users» or «no transactions».
    if (results.some((r) => r.status === 'rejected')) {
      setLoadError('بخشی از دادهٔ ادمین بارگذاری نشد. اتصال را بررسی کنید.');
    }
    setGrowthVersion((v) => v + 1);
    setIsLoading(false);
  };

  useEffect(() => {
    void fetchAdminData();
  }, [authToken]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const isFirstUsersQuery = useRef(true);
  useEffect(() => {
    if (isFirstUsersQuery.current) {
      isFirstUsersQuery.current = false; // the first page comes with fetchAdminData
      return;
    }
    loadUsers(0).catch(() => setLoadError('جستجوی کاربران ناموفق بود. اتصال را بررسی کنید.'));
  }, [usersQuery]);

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
          grantPassDays: newUserPass === 'pass' ? 90 : undefined,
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

  const handleUpdateUserPass = async (userId: string, grants: boolean, grantDays = 90) => {
    setIsUpdatingUser(userId);
    setActionMessage(null);
    try {
      // ADR-040: grant adds days by the purchase rule; revoke ends the pass now (records stay).
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(grants ? { grantPassDays: grantDays } : { revokePass: true })
      });

      const data = await res.json().catch(() => null);
      if (res.ok) {
        soundFX.playCheck();
        setActionTone('success');
        setActionMessage(grants ? 'گذرنامهٔ فصل کاربر تمدید شد.' : 'گذرنامهٔ فصل کاربر پایان یافت؛ سوابقش دست‌نخورده است.');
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

  const [growthVersion, setGrowthVersion] = useState(0);
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/admin/growth?range=${analyticsTimeRange}`, { headers: getHeaders() })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((data) => {
        if (!cancelled) setGrowth(data.growth);
      })
      .catch(() => {
        if (cancelled) return;
        setGrowth(null);
        setLoadError('آمار رشد بارگذاری نشد. اتصال را بررسی کنید.');
      });
    return () => {
      cancelled = true;
    };
  }, [analyticsTimeRange, authToken, growthVersion]);

  // Macro Timeframe & Comparative Analytics (Signups vs pass purchases & Revenue)
  const macroAnalytics = React.useMemo(() => {
    const percent = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : 0);
    const window = growth?.window ?? { count: 0, active: 0, passHolders: 0, revenueToman: 0, paidTransactions: 0 };
    const rows = growth?.buckets ?? [];
    const weekDay = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fa-IR', { weekday: 'long' });
    const label = (ago: number, fromDay: string) => {
      if (analyticsTimeRange === '7d') return ago === 0 ? 'امروز' : ago === 1 ? 'دیروز' : weekDay(fromDay);
      if (analyticsTimeRange === '30d')
        return ago === 0 ? '۳ روز اخیر' : `${toPersianDigits(ago * 3 + 1)}-${toPersianDigits((ago + 1) * 3)} روز پیش`;
      const unit = analyticsTimeRange === '90d' ? 'هفته' : 'ماه';
      return ago === 0 ? `${unit} جاری` : `${unit} ${toPersianDigits(rows.length - ago)}`;
    };
    const buckets = rows.map((b) => ({
      key: b.fromDay,
      label: label(b.ago, b.fromDay),
      subLabel: formatPersianDate(b.fromDay, { short: true }),
      signups: b.signups,
      passConversions: b.passHolders,
      revenue: b.revenueToman,
      conversionRate: Math.round(percent(b.passHolders, b.signups)),
      isCurrentPeriod: b.ago === 0,
    }));

    return {
      windowSignups: window.count,
      windowPassBuyers: window.passHolders,
      windowRevenue: window.revenueToman,
      windowConversionRate: Number(percent(window.passHolders, window.count).toFixed(1)),
      windowAOV: window.paidTransactions > 0 ? Math.round(window.revenueToman / window.paidTransactions) : 0,
      windowActiveUsers: window.active,
      buckets,
      maxBucketVolume: Math.max(1, ...buckets.map((b) => Math.max(b.signups, b.passConversions))),
    };
  }, [growth, analyticsTimeRange]);

  // Comprehensive Excel/CSV Exporter (UTF-8 with BOM for Excel Persian Compatibility)
  const handleExportComprehensiveCSV = async (type: 'users' | 'subscriptions') => {
    try {
      // The file holds every row, so it walks all pages; the screen keeps only what it shows.
      const everyRow = async <T extends { id: string }>(): Promise<T[]> => {
        let all: T[] = [];
        for (let offset = 0; ; offset += ADMIN_EXPORT_PAGE) {
          const page = await fetchPage(type, offset, ADMIN_EXPORT_PAGE);
          all = appendNew(all, page.items as T[]);
          if (page.items.length === 0 || offset + page.items.length >= page.total) return all;
        }
      };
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
          'تاریخ پایان گذرنامه (شمسی)',
          'روزهای باقیماندهٔ گذرنامه',
          'تعداد روزهای ثبت‌شده (Logs)',
          'تعداد فصل‌ها',
          'تعداد تراکنش‌های پرداخت'
        ];

        const rows = (await everyRow<AdminUserItem>()).map(u => {
          const role = u.isSuperAdmin ? 'سوپر ادمین (فرمانده ارشد)' : u.isAdmin ? 'مدیر سامانه' : 'کاربر عادی';
          const passLabel = holdsPass(u) ? 'دارای گذرنامه' : 'بدون گذرنامه';
          const jalaliCreated = u.createdAt ? formatPersianDate(u.createdAt.split('T')[0]) : '---';
          const isoCreated = u.createdAt || '---';
          const passEnd = passEndsAt(u);
          const jalaliExpires = passEnd ? formatPersianDate(passEnd.split('T')[0]) : 'ندارد';

          let remainingDays = '0';
          if (passEnd) {
            const diff = Math.ceil((new Date(passEnd).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
            remainingDays = diff > 0 ? String(diff) : 'منقضی‌شده';
          }

          return [
            `"${u.id}"`,
            `"${(u.name || 'بدون نام').replace(/"/g, '""')}"`,
            `"${u.phoneNumber || '---'}"`,
            `"${u.email || '---'}"`,
            `"${role}"`,
            `"${passLabel}"`,
            `"${u.passPlanId || '---'}"`,
            `"${jalaliCreated}"`,
            `"${isoCreated}"`,
            `"${jalaliExpires}"`,
            `"${remainingDays}"`,
            `"${u.logsCount || 0}"`,
            `"${u.cyclesCount || 0}"`,
            `"${u.subscriptionsCount || 0}"`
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

        const rows = (await everyRow<AdminSubscriptionItem>()).map(s => {
          const jalaliDate = s.createdAt ? formatPersianDate(s.createdAt.split('T')[0]) : '---';
          const statusFa = s.status === 'SUCCESS' ? 'موفق' : s.status === 'FAILED' ? 'ناموفق' : 'در انتظار';
          const planTitle = getPlanById(s.planId)?.titleFa ?? s.planId;
          const userName = s.userName || 'کاربر';

          return [
            `"${s.id}"`,
            `"${userName.replace(/"/g, '""')}"`,
            `"${s.userId ?? '---'}"`,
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
      setActionTone('success');
      setActionMessage(`فایل اکسل/CSV جامع (${fileName}) با موفقیت دانلود گردید.`);
    } catch (err) {
      console.error('Export error:', err);
      setActionTone('error');
      setActionMessage('ایجاد فایل گزارش اکسل ناموفق بود؛ لطفاً دسترسی مرورگر را بررسی کرده و مجدداً امتحان نمایید.');
    }
  };

  const cohortData = React.useMemo(() => {
    const view = (c?: AdminCohort) => ({
      count: c?.count ?? 0,
      activeRate: c?.count ? Math.round((c.active / c.count) * 100) : 0,
      passCount: c?.passHolders ?? 0,
    });
    return {
      newbies: view(growth?.cohorts.newbies),
      settled: view(growth?.cohorts.settled),
      veterans: view(growth?.cohorts.veterans),
    };
  }, [growth]);

  // Copy Executive KPI Summary Report for Product Manager / Management
  const handleCopyExecutiveSummary = () => {
    if (!growth) return;
    const { count, active, paidTransactions: successfulSubs } = growth.totals;
    const activeUsersCount = active;
    const activeRate = count > 0 ? ((active / count) * 100).toFixed(0) : '۰';

    const report = `گزارش تحلیلی و عملکرد سیستم دیسیپلین بوشیدو
بازه زمانی گزارش: ${analyticsTimeRange === '7d' ? '۷ روز اخیر' : analyticsTimeRange === '30d' ? '۳۰ روز اخیر' : analyticsTimeRange === '90d' ? '۹۰ روز اخیر (فصل)' : analyticsTimeRange === '1y' ? '۱ سال اخیر' : 'کل تاریخچه'}
تاریخ صدور: ${new Date().toLocaleDateString('fa-IR')}
------------------------------------------------
کل جنگجویان ثبت‌نامی در بازه: ${toPersianDigits(macroAnalytics.windowSignups)} نفر
کاربران تازهٔ دارای گذرنامه در بازه: ${toPersianDigits(macroAnalytics.windowPassBuyers)} نفر
نرخ تبدیل به گذرنامه: ${toPersianDigits(macroAnalytics.windowConversionRate)}٪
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

  return (
    <div className="ds-page-stack animate-in fade-in duration-200 w-full layout-view-wide" dir="rtl">
      
      {/* List/settings page type (ADR-039): plain page header; back at the start, refresh as the one action. */}
      <PageHeader
        id="admin-page-header"
        title="مدیریت کاربران"
        subtitle={
          <>
            {isCallerSuperAdmin ? 'سوپر ادمین: انتصاب و عزل مدیران، فصل‌ها و تراکنش‌ها' : 'مدیر عملیاتی: کاربران عادی (حساب مدیران محافظت‌شده است)'}
            {`، پایگاه داده: ${stats?.databaseMode || 'PostgreSQL'}`}
          </>
        }
        back={onBack ? { label: 'بازگشت به بیشتر', onBack } : undefined}
        actions={
          <Button variant="secondary" onClick={fetchAdminData} loading={isLoading}>
            <RefreshCw aria-hidden="true" />
            <span>به‌روزرسانی</span>
          </Button>
        }
      />

      {/* Load Error Banner */}
      {loadError && (
        <div
          role="alert"
          aria-live="assertive"
          className="ds-form-error flex-wrap justify-between"
        >
          <div className="flex items-center gap-2">
            <AlertOctagon className="w-4 h-4 text-danger shrink-0" aria-hidden="true" />
            <span>{loadError}</span>
          </div>
          <Button variant="secondary"
            type="button"
            onClick={fetchAdminData}
            disabled={isLoading}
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
        <Card className="flex flex-col justify-between">
          <div className="flex items-center justify-between text-role-secondary text-xs font-semibold">
            <span>کل جنگجویان ثبت‌شده</span>
            <Users className="w-4 h-4 text-role-muted" aria-hidden="true" />
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold text-role-primary font-mono">
              {toPersianDigits(stats?.totalUsers ?? 0)}
            </span>
            <span className="text-xs text-role-muted ms-2">کاربر</span>
          </div>
        </Card>

        {/* Pass holders */}
        <Card className="flex flex-col justify-between">
          <div className="flex items-center justify-between text-role-secondary text-xs font-semibold">
            <span>گذرنامه‌های فعال یا در مکث</span>
            <Crown className="w-4 h-4 text-reward" aria-hidden="true" />
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold text-role-primary font-mono">
              {toPersianDigits(stats?.passHolders ?? 0)}
            </span>
            <span className="text-xs text-role-muted ms-2">کاربر</span>
          </div>
        </Card>

        {/* Revenue */}
        <Card className="flex flex-col justify-between">
          <div className="flex items-center justify-between text-role-secondary text-xs font-semibold">
            <span>درآمد کل اشتراک‌ها</span>
            <CreditCard className="w-4 h-4 text-role-muted" aria-hidden="true" />
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold text-role-primary font-mono">
              {formatPersianToman(stats?.totalRevenueToman || 0)}
            </span>
          </div>
        </Card>

        {/* Cycles & Logs */}
        <Card className="flex flex-col justify-between">
          <div className="flex items-center justify-between text-role-secondary text-xs font-semibold">
            <span>فصل‌ها و روزهای ثبت‌شده</span>
            <Database className="w-4 h-4 text-role-muted" aria-hidden="true" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-role-primary font-mono">
              {toPersianDigits(stats?.activeCycles ?? 0)}
            </span>
            <span className="text-xs text-role-muted">فصل /</span>
            <span className="text-lg font-bold text-role-secondary font-mono">
              {toPersianDigits(stats?.totalLogs ?? 0)}
            </span>
            <span className="text-xs text-role-muted">روز ثبت‌شده</span>
          </div>
        </Card>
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
            totals={growth?.totals ?? EMPTY_TOTALS}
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
            totals={growth?.totals ?? EMPTY_TOTALS}
            filteredUsers={users}
            matchCount={usersTotal}
            isLoadingMore={isLoadingMore}
            onLoadMore={() => void loadMore('users')}
            isCallerSuperAdmin={isCallerSuperAdmin}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            filterPass={filterPass}
            setFilterPass={setFilterPass}
            isCreateUserOpen={isCreateUserOpen}
            setIsCreateUserOpen={setIsCreateUserOpen}
            newUserName={newUserName}
            setNewUserName={setNewUserName}
            newUserContact={newUserContact}
            setNewUserContact={setNewUserContact}
            newUserPass={newUserPass}
            setNewUserPass={setNewUserPass}
            newUserIsAdmin={newUserIsAdmin}
            setNewUserIsAdmin={setNewUserIsAdmin}
            isCreatingUser={isCreatingUser}
            isUpdatingUser={isUpdatingUser}
            handleCreateTestUser={handleCreateTestUser}
            handleExportComprehensiveCSV={handleExportComprehensiveCSV}
            handleUpdateUserPass={handleUpdateUserPass}
            handleToggleAdminStatus={handleToggleAdminStatus}
            onImpersonateUser={onImpersonateUser}
          />
        )}

        {/* SUB-TAB 3: SUBSCRIPTIONS & TRANSACTIONS AUDIT */}
        {activeSubTab === 'subscriptions' && (
          <AdminSubscriptionsTab
            subscriptions={subscriptions}
            totals={growth?.totals ?? EMPTY_TOTALS}
            totalRevenueToman={stats?.totalRevenueToman ?? 0}
            isLoadingMore={isLoadingMore}
            onLoadMore={() => void loadMore('subscriptions')}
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
