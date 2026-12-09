import React from 'react';
import { AdminUserItem, UserProfile } from '../../../types';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import { formatPersianDate } from '../../../shared/utils/dateUtils';
import {
  UserPlus,
  Download,
  FileSpreadsheet,
  Search,
  Crown,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Eye,
  User,
  CheckCircle2,
  Clock,
  Lock as LockIcon,
} from 'lucide-react';

export interface AdminUsersTabProps {
  currentUser: UserProfile;
  users: AdminUserItem[];
  filteredUsers: AdminUserItem[];
  isCallerSuperAdmin: boolean;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  filterTier: 'all' | 'vip' | 'free';
  setFilterTier: (tier: 'all' | 'vip' | 'free') => void;
  isCreateUserOpen: boolean;
  setIsCreateUserOpen: (open: boolean) => void;
  newUserName: string;
  setNewUserName: (v: string) => void;
  newUserContact: string;
  setNewUserContact: (v: string) => void;
  newUserTier: 'free' | 'vip_samurai';
  setNewUserTier: (v: 'free' | 'vip_samurai') => void;
  newUserIsAdmin: boolean;
  setNewUserIsAdmin: (v: boolean) => void;
  isCreatingUser: boolean;
  isUpdatingUser: string | null;
  handleCreateTestUser: (e: React.FormEvent) => void;
  handleExportComprehensiveCSV: (type: 'users' | 'subscriptions') => void;
  handleUpdateUserTier: (userId: string, targetTier: 'vip_samurai' | 'ronin_free', daysExtension?: number) => void;
  handleToggleAdminStatus: (userId: string, currentAdminStatus: boolean) => void;
  onImpersonateUser?: (user: AdminUserItem) => void;
}

export const AdminUsersTab: React.FC<AdminUsersTabProps> = ({
  currentUser,
  users,
  filteredUsers,
  isCallerSuperAdmin,
  searchQuery,
  setSearchQuery,
  filterTier,
  setFilterTier,
  isCreateUserOpen,
  setIsCreateUserOpen,
  newUserName,
  setNewUserName,
  newUserContact,
  setNewUserContact,
  newUserTier,
  setNewUserTier,
  newUserIsAdmin,
  setNewUserIsAdmin,
  isCreatingUser,
  isUpdatingUser,
  handleCreateTestUser,
  handleExportComprehensiveCSV,
  handleUpdateUserTier,
  handleToggleAdminStatus,
  onImpersonateUser,
}) => (
          <div className="space-y-4 animate-in fade-in duration-200">
          {/* Create Test User Header Button & Collapsible Form */}
          <div className="surface-z1 border-standard radius-card p-4 shadow-subtle">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-sm text-role-primary flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-amber" />
                  <span>ایجاد حساب کاربری آزمایشی و تست چندکاربره</span>
                </h3>
                <p className="text-xs text-role-secondary mt-0.5">
                  می‌توانید برای شبیه‌سازی کاربران مختلف (عادی، VIP یا مدیر) حساب جدید ایجاد نمایید و سامانه را از دید آنها بررسی کنید.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsCreateUserOpen(!isCreateUserOpen)}
                className="btn-contract-secondary font-bold text-xs px-4 py-2 radius-component flex items-center gap-2 shrink-0 shadow-subtle focus-ring-tactical"
              >
                <UserPlus className="w-4 h-4" />
                <span>{isCreateUserOpen ? 'بستن فرم ایجاد' : 'ایجاد حساب کاربری تست جدید'}</span>
              </button>
            </div>

            {isCreateUserOpen && (
              <form onSubmit={handleCreateTestUser} className="mt-3 surface-z2 radius-component p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 border border-standard/40 shadow-subtle">
                <div>
                  <label className="block text-micro font-bold text-role-primary mb-1">نام جنگجو / کاربر</label>
                  <input
                    type="text"
                    required
                    placeholder="مثال: رستم جنگجو"
                    value={newUserName}
                    onChange={e => setNewUserName(e.target.value)}
                    className="w-full surface-z0 border-standard radius-component px-3 py-2 text-xs text-role-primary focus:outline-none focus:border-focus-ring focus-ring-neutral transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-micro font-bold text-role-primary mb-1">ایمیل یا شماره موبایل</label>
                  <input
                    type="text"
                    placeholder="0912... یا test@user.com"
                    value={newUserContact}
                    onChange={e => setNewUserContact(e.target.value)}
                    className="w-full surface-z0 border-standard radius-component px-3 py-2 text-xs text-role-primary focus:outline-none focus:border-focus-ring focus-ring-neutral transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-micro font-bold text-role-primary mb-1">نوع اشتراک اولیه</label>
                  <select
                    value={newUserTier}
                    onChange={e => setNewUserTier(e.target.value as any)}
                    className="w-full surface-z0 border-standard radius-component px-3 py-2 text-xs text-role-primary focus:outline-none focus:border-focus-ring focus-ring-neutral transition-colors cursor-pointer"
                  >
                    <option value="free">رونین عادی (رایگان)</option>
                    <option value="vip_samurai">سامورایی ویژه (VIP)</option>
                  </select>
                </div>

                <div className="flex items-end gap-2">
                  <label className={`flex items-center gap-2 surface-z0 border-standard radius-component px-3 py-2 text-xs text-role-secondary h-[38px] flex-1 ${
                    isCallerSuperAdmin ? 'cursor-pointer' : 'opacity-60 cursor-not-allowed'
                  }`}>
                    <input
                      type="checkbox"
                      checked={newUserIsAdmin}
                      disabled={!isCallerSuperAdmin}
                      onChange={e => setNewUserIsAdmin(e.target.checked)}
                      className="accent-amber rounded"
                    />
                    <span className="text-micro font-bold">
                      {isCallerSuperAdmin ? 'دسترسی مدیر سامانه (Admin)' : 'دسترسی مدیر (منحصراً توسط سوپر ادمین)'}
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={isCreatingUser}
                    className="btn-contract-primary font-bold text-xs px-4 py-2 radius-component h-[38px] flex items-center justify-center shrink-0 focus-ring-tactical"
                  >
                    {isCreatingUser ? 'در حال ثبت...' : 'ثبت کاربر'}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Filter and Search Bar */}
          <div className="surface-z1 border-standard radius-card p-3 sm:p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <input
                type="text"
                placeholder="جستجو با نام، شماره یا ایمیل..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full surface-z0 border-standard radius-component px-9 py-2 text-xs text-role-primary placeholder:text-role-muted focus:outline-none focus:border-focus-ring focus-ring-neutral transition-colors"
              />
              <Search className="w-4 h-4 text-role-muted absolute right-3 top-2.5" />
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <button
                onClick={() => setFilterTier('all')}
                className={`px-3 py-1.5 radius-control text-xs font-bold ${
                  filterTier === 'all' ? 'btn-contract-secondary text-role-primary' : 'btn-contract-ghost text-role-muted'
                }`}
              >
                همه ({toPersianDigits(users.length)})
              </button>
              <button
                onClick={() => setFilterTier('vip')}
                className={`px-3 py-1.5 radius-control text-xs font-bold flex items-center gap-1 ${
                  filterTier === 'vip' ? 'btn-contract-secondary text-amber' : 'btn-contract-ghost text-role-muted'
                }`}
              >
                <Crown className="w-3.5 h-3.5 text-amber" />
                <span>ویژه VIP ({toPersianDigits(users.filter(u => u.isVip).length)})</span>
              </button>
              <button
                onClick={() => setFilterTier('free')}
                className={`px-3 py-1.5 radius-control text-xs font-bold ${
                  filterTier === 'free' ? 'btn-contract-secondary text-role-primary' : 'btn-contract-ghost text-role-muted'
                }`}
              >
                رایگان ({toPersianDigits(users.filter(u => !u.isVip).length)})
              </button>

              <button
                type="button"
                onClick={() => handleExportComprehensiveCSV('users')}
                className="surface-z2 hover:bg-surface-elevated text-role-primary border-standard text-xs font-bold px-3 py-1.5 radius-component flex items-center gap-1.5 transition-colors cursor-pointer mr-auto sm:mr-0"
                title="دانلود فایل اکسل دیتابیس کاربران"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald" />
                <span>خروجی اکسل</span>
              </button>
            </div>
          </div>

          {/* Users Table / Cards */}
          <div className="surface-z1 border-standard radius-card overflow-hidden shadow-subtle">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="surface-z0 text-role-muted border-b border-standard font-bold">
                    <th className="py-3 px-4">کاربر</th>
                    <th className="py-3 px-4">اطلاعات تماس</th>
                    <th className="py-3 px-4">وضعیت اشتراک</th>
                    <th className="py-3 px-4">عملکرد (چرخه/لاگ)</th>
                    <th className="py-3 px-4">انقضای VIP</th>
                    <th className="py-3 px-4 text-center">اقدام مدیریتی / سوییچ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-subtle)]">
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-role-muted">
                        هیچ کاربری با این مشخصات یافت نشد.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map(user => {
                      const isCurrentUser = user.id === currentUser?.id;
                      const isVip = user.isVip;

                      return (
                        <tr key={user.id} className="hover:surface-z2 transition-colors">
                          {/* User Name & ID */}
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 radius-control surface-z2 border-standard inline-flex items-center justify-center font-bold text-role-secondary leading-none">
                                {user.name ? (
                                  user.name.slice(0, 1)
                                ) : (
                                  <img
                                    src="/brand/bushido-mark-white.svg"
                                    alt=""
                                    width={16}
                                    height={16}
                                    className="block w-4 h-4 select-none"
                                    draggable={false}
                                    aria-hidden="true"
                                  />
                                )}
                              </div>
                              <div>
                                <div className="font-bold text-role-primary flex items-center gap-1.5 flex-wrap">
                                  <span>{user.name}</span>
                                  {isCurrentUser && (
                                    <span className="text-micro bg-blue-subtle text-blue px-1.5 py-0.2 radius-badge font-mono">
                                      شما
                                    </span>
                                  )}
                                  {user.isSuperAdmin ? (
                                    <span className="text-micro bg-amber-subtle text-amber border border-amber/50 px-1.5 py-0.5 radius-badge font-black inline-flex items-center gap-0.5 shadow-subtle">
                                      <span>👑</span>
                                      <span>سوپر ادمین</span>
                                    </span>
                                  ) : user.isAdmin ? (
                                    <span className="text-micro bg-debt-subtle text-debt border border-debt-subtle px-1.5 py-0.2 radius-badge font-bold">
                                      مدیر
                                    </span>
                                  ) : null}
                                </div>
                                <span className="text-micro text-role-muted font-mono">
                                  {user.id}
                                </span>
                              </div>
                            </div>
                          </td>

                          {/* Contact Info */}
                          <td className="py-3.5 px-4 font-mono text-role-secondary text-micro">
                            {user.phoneNumber || user.email || 'حساب مهمان'}
                          </td>

                          {/* Tier Badge */}
                          <td className="py-3.5 px-4">
                            {isVip ? (
                              <span className="inline-flex items-center gap-1 bg-amber-subtle text-amber border border-amber-subtle px-2.5 py-0.5 radius-badge text-micro font-bold">
                                <Crown className="w-3 h-3 text-amber" />
                                <span>سامورایی VIP</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 surface-z2 text-role-muted px-2 py-0.5 radius-badge text-micro">
                                <span>رونین (رایگان)</span>
                              </span>
                            )}
                          </td>

                          {/* Cycles & Logs */}
                          <td className="py-3.5 px-4 text-role-secondary font-mono text-micro">
                            <span>{toPersianDigits(user.cyclesCount || 0)} چرخه</span>
                            <span className="text-role-muted mx-1">/</span>
                            <span>{toPersianDigits(user.logsCount || 0)} روز</span>
                          </td>

                          {/* VIP Expiry */}
                          <td className="py-3.5 px-4 text-role-muted text-micro">
                            {user.vipExpiresAt ? (
                              <span className="text-emerald font-mono">
                                {new Date(user.vipExpiresAt).toLocaleDateString('fa-IR')}
                              </span>
                            ) : (
                              <span className="text-role-muted">—</span>
                            )}
                          </td>

                          {/* Action Controls */}
                          <td className="py-3.5 px-4 text-center">
                            <div className="flex items-center justify-center gap-1.5 flex-wrap">
                              {/* 1. Super Admin Shield: Full Immutability */}
                              {user.isSuperAdmin ? (
                                <span 
                                  className="px-2.5 py-1 radius-control text-micro font-bold border border-amber/40 bg-amber-subtle text-amber flex items-center gap-1 select-none"
                                  title="حساب مالک و سوپر ادمین دارای مصونیت کامل است و قابل تغییر، تنزل یا عزل نمی‌باشد."
                                >
                                  <LockIcon className="w-3 h-3 text-amber" />
                                  <span>مصونیت دائم</span>
                                </span>
                              ) : user.isAdmin ? (
                                /* 2. Admin Accounts: Fully Protected against Non-Super-Admins */
                                !isCallerSuperAdmin ? (
                                  <span 
                                    className="px-2.5 py-1 radius-control text-micro font-bold border border-standard surface-z2 text-role-muted flex items-center gap-1.5 select-none"
                                    title="تغییر مشخصات، تنزل یا عزل سایر مدیران منحصراً در صلاحیت سوپر ادمین است."
                                  >
                                    <ShieldAlert className="w-3.5 h-3.5 text-role-muted" />
                                    <span>حفاظت مدیر</span>
                                  </span>
                                ) : (
                                  /* Caller IS Super Admin: Can manage other Admins */
                                  <>
                                    {!isCurrentUser && (
                                      <button
                                        type="button"
                                        onClick={() => handleToggleAdminStatus(user.id, true)}
                                        disabled={isUpdatingUser === user.id}
                                        className="btn-contract-ghost text-autopsy hover:bg-debt-subtle/30 px-2.5 py-1 radius-control text-micro font-bold flex items-center gap-1 transition-colors"
                                        title="عزل این کاربر از مدیریت سامانه و بازگردانی به کاربر عادی"
                                      >
                                        <ShieldCheck className="w-3.5 h-3.5 text-autopsy" />
                                        <span>عزل ادمین</span>
                                      </button>
                                    )}
                                    <button
                                      onClick={() => handleUpdateUserTier(user.id, 'vip_samurai', 90)}
                                      disabled={isUpdatingUser === user.id}
                                      className="btn-contract-secondary text-amber px-2.5 py-1 radius-control text-micro font-bold"
                                      title="تمدید ۹۰ روزه اشتراک"
                                    >
                                      +۹۰ روز
                                    </button>
                                  </>
                                )
                              ) : (
                                /* 3. Regular Users */
                                <>
                                  {/* Super Admin only: Promote regular user to Admin */}
                                  {isCallerSuperAdmin && !isCurrentUser && (
                                    <button
                                      type="button"
                                      onClick={() => handleToggleAdminStatus(user.id, false)}
                                      disabled={isUpdatingUser === user.id}
                                      className="btn-contract-secondary text-role-muted hover:text-role-primary px-2 py-1 radius-control text-micro font-bold flex items-center gap-1 transition-colors"
                                      title="ارتقای این کاربر به سطح دسترسی مدیر سامانه (Admin)"
                                    >
                                      <ShieldCheck className="w-3.5 h-3.5 text-role-muted" />
                                      <span>ارتقا ادمین</span>
                                    </button>
                                  )}

                                  {/* Impersonate / Switch View (Only for regular users) */}
                                  {onImpersonateUser && !isCurrentUser && (
                                    <button
                                      type="button"
                                      onClick={() => onImpersonateUser(user)}
                                      className="btn-contract-secondary text-blue px-2.5 py-1 radius-control text-micro font-bold flex items-center gap-1 focus-ring-tactical"
                                      title="مشاهده سامانه از دید این کاربر"
                                    >
                                      <Eye className="w-3.5 h-3.5 text-blue" />
                                      <span>دید کاربر</span>
                                    </button>
                                  )}

                                  {/* VIP Controls for Regular Users */}
                                  {isVip ? (
                                    <>
                                      <button
                                        onClick={() => handleUpdateUserTier(user.id, 'vip_samurai', 90)}
                                        disabled={isUpdatingUser === user.id}
                                        className="btn-contract-secondary text-amber px-2.5 py-1 radius-control text-micro font-bold"
                                        title="تمدید ۹۰ روزه اشتراک"
                                      >
                                        +۹۰ روز
                                      </button>
                                      <button
                                        onClick={() => handleUpdateUserTier(user.id, 'ronin_free')}
                                        disabled={isUpdatingUser === user.id}
                                        className="btn-contract-danger-ghost px-2 py-1 radius-control text-micro font-bold"
                                        title="تنزل به حساب رایگان"
                                      >
                                        تنزل
                                      </button>
                                    </>
                                  ) : (
                                    <button
                                      onClick={() => handleUpdateUserTier(user.id, 'vip_samurai', 90)}
                                      disabled={isUpdatingUser === user.id}
                                      className="btn-contract-mastery px-3 py-1 radius-control text-micro font-bold shadow-subtle flex items-center gap-1 focus-ring-tactical"
                                    >
                                      <Crown className="w-3 h-3 text-canvas-root" />
                                      <span>ارتقا VIP</span>
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
);
