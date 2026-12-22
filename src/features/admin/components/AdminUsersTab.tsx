import { holdsPass, passEndsAt } from '../adminPass';
import React, { useEffect, useState } from 'react';
import { AdminGrowth, AdminUserItem, UserProfile } from '../../../../shared/types';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';
import { useWindowSizeClass } from '../../../shared/hooks/useWindowSizeClass';
import {
  UserPlus,
  FileSpreadsheet,
  Search,
  Crown,
  ShieldAlert,
  ShieldCheck,
  Eye,
  Lock as LockIcon,
} from 'lucide-react';

import { Button, RowButton, SelectField, TextField, Card, OptionButton, EmptyState } from '../../../design-system';
export interface AdminUsersTabProps {
  currentUser: UserProfile;
  totals: AdminGrowth['totals'];
  /** The loaded pages of the current search and filter (the server filters). */
  filteredUsers: AdminUserItem[];
  /** How many accounts match in all. */
  matchCount: number;
  isLoadingMore: boolean;
  onLoadMore: () => void;
  isCallerSuperAdmin: boolean;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  filterPass: 'all' | 'pass' | 'none';
  setFilterPass: (filter: 'all' | 'pass' | 'none') => void;
  isCreateUserOpen: boolean;
  setIsCreateUserOpen: (open: boolean) => void;
  newUserName: string;
  setNewUserName: (v: string) => void;
  newUserContact: string;
  setNewUserContact: (v: string) => void;
  newUserPass: 'none' | 'pass';
  setNewUserPass: (v: 'none' | 'pass') => void;
  newUserIsAdmin: boolean;
  setNewUserIsAdmin: (v: boolean) => void;
  isCreatingUser: boolean;
  isUpdatingUser: string | null;
  handleCreateTestUser: (e: React.FormEvent) => void;
  handleExportComprehensiveCSV: (type: 'users' | 'subscriptions') => void;
  handleUpdateUserPass: (userId: string, grants: boolean, grantDays?: number) => void;
  handleToggleAdminStatus: (userId: string, currentAdminStatus: boolean) => void;
  onImpersonateUser?: (user: AdminUserItem) => void;
}

interface UserActionProps {
  user: AdminUserItem;
  currentUser: UserProfile;
  isCallerSuperAdmin: boolean;
  isUpdatingUser: string | null;
  handleUpdateUserPass: AdminUsersTabProps['handleUpdateUserPass'];
  handleToggleAdminStatus: AdminUsersTabProps['handleToggleAdminStatus'];
  onImpersonateUser?: AdminUsersTabProps['onImpersonateUser'];
}

function UserAdminActions({
  user,
  currentUser,
  isCallerSuperAdmin,
  isUpdatingUser,
  handleUpdateUserPass,
  handleToggleAdminStatus,
  onImpersonateUser,
}: UserActionProps) {
  const isCurrentUser = user.id === currentUser?.id;
  const hasPass = holdsPass(user);

  if (user.isSuperAdmin) {
    return (
      <span
        className="px-2 py-1 radius-control-sm text-xs font-bold border-subtle surface-z2 text-role-secondary flex items-center gap-1 select-none"
        title="حساب مالک و سوپر ادمین دارای مصونیت کامل است و قابل تغییر، تنزل یا عزل نمی‌باشد."
      >
        <LockIcon className="w-3 h-3" />
        <span>مصونیت دائم</span>
      </span>
    );
  }

  if (user.isAdmin) {
    if (!isCallerSuperAdmin) {
      return (
        <span
          className="px-2 py-1 radius-control-sm text-xs font-bold border border-standard surface-z2 text-role-muted flex items-center gap-2 select-none"
          title="تغییر مشخصات، تنزل یا عزل سایر مدیران منحصراً در صلاحیت سوپر ادمین است."
        >
          <ShieldAlert className="w-3.5 h-3.5 text-role-muted" />
          <span>حفاظت مدیر</span>
        </span>
      );
    }

    return (
      <>
        {!isCurrentUser && (
          <Button variant="ghost"
            type="button"
            onClick={() => handleToggleAdminStatus(user.id, true)}
            disabled={isUpdatingUser === user.id}
            title="عزل این کاربر از مدیریت سامانه و بازگردانی به کاربر عادی"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-autopsy" />
            <span>عزل ادمین</span>
          </Button>
        )}
        <Button variant="secondary"
          type="button"
          onClick={() => handleUpdateUserPass(user.id, true, 90)}
          disabled={isUpdatingUser === user.id}
          title="تمدید ۹۰ روزه اشتراک"
        >
          +۹۰ روز
        </Button>
      </>
    );
  }

  return (
    <>
      {isCallerSuperAdmin && !isCurrentUser && (
        <Button variant="secondary"
          type="button"
          onClick={() => handleToggleAdminStatus(user.id, false)}
          disabled={isUpdatingUser === user.id}
          title="ارتقای این کاربر به سطح دسترسی مدیر سامانه (Admin)"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-role-muted" />
          <span>ارتقا ادمین</span>
        </Button>
      )}

      {onImpersonateUser && !isCurrentUser && (
        <Button variant="secondary"
          type="button"
          onClick={() => onImpersonateUser(user)}
          title="مشاهده سامانه از دید این کاربر"
        >
          <Eye className="w-3.5 h-3.5 text-info" />
          <span>دید کاربر</span>
        </Button>
      )}

      {hasPass ? (
        <>
          <Button variant="secondary"
            type="button"
            onClick={() => handleUpdateUserPass(user.id, true, 90)}
            disabled={isUpdatingUser === user.id}
            title="تمدید ۹۰ روزه اشتراک"
          >
            +۹۰ روز
          </Button>
          <Button variant="danger-ghost"
            type="button"
            onClick={() => handleUpdateUserPass(user.id, false)}
            disabled={isUpdatingUser === user.id}
            title="تنزل به حساب رایگان"
          >
            تنزل
          </Button>
        </>
      ) : (
        <Button variant="secondary"
          type="button"
          onClick={() => handleUpdateUserPass(user.id, true, 90)}
          disabled={isUpdatingUser === user.id}
        >
          <Crown className="w-3 h-3" aria-hidden="true" />
          <span>افزودن ۹۰ روز گذرنامه</span>
        </Button>
      )}
    </>
  );
}

/** Paging control shared by the admin lists; disappears once every match is loaded. */
export function LoadMoreRow({ shown, total, loading, onLoadMore }: { shown: number; total: number; loading: boolean; onLoadMore: () => void }) {
  if (shown >= total) return null;
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs text-role-secondary">
        {toPersianDigits(shown)} از {toPersianDigits(total)}
      </span>
      <Button variant="secondary" type="button" onClick={onLoadMore} loading={loading}>
        نمایش بیشتر
      </Button>
    </div>
  );
}

export const AdminUsersTab: React.FC<AdminUsersTabProps> = ({
  currentUser,
  totals,
  filteredUsers,
  matchCount,
  isLoadingMore,
  onLoadMore,
  isCallerSuperAdmin,
  searchQuery,
  setSearchQuery,
  filterPass,
  setFilterPass,
  isCreateUserOpen,
  setIsCreateUserOpen,
  newUserName,
  setNewUserName,
  newUserContact,
  setNewUserContact,
  newUserPass,
  setNewUserPass,
  newUserIsAdmin,
  setNewUserIsAdmin,
  isCreatingUser,
  isUpdatingUser,
  handleCreateTestUser,
  handleExportComprehensiveCSV,
  handleUpdateUserPass,
  handleToggleAdminStatus,
  onImpersonateUser,
}) => {
  const sizeClass = useWindowSizeClass();
  const dualPane = sizeClass === 'expanded';
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  useEffect(() => {
    if (filteredUsers.length === 0) {
      setSelectedUserId(null);
      return;
    }
    if (!selectedUserId || !filteredUsers.some((u) => u.id === selectedUserId)) {
      setSelectedUserId(filteredUsers[0].id);
    }
  }, [filteredUsers, selectedUserId]);

  const selectedUser =
    filteredUsers.find((u) => u.id === selectedUserId) ?? null;

  const actionProps = {
    currentUser,
    isCallerSuperAdmin,
    isUpdatingUser,
    handleUpdateUserPass,
    handleToggleAdminStatus,
    onImpersonateUser,
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      {/* Create Test User Header Button & Collapsible Form */}
      <Card>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-sm text-role-primary flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-role-secondary" />
              <span>ایجاد حساب کاربری آزمایشی و تست چندکاربره</span>
            </h3>
            <p className="text-xs text-role-secondary mt-0.5">
              می‌توانید برای شبیه‌سازی کاربران مختلف (بدون گذرنامه، با گذرنامه یا مدیر) حساب جدید ایجاد نمایید و سامانه را از دید آنها بررسی کنید.
            </p>
          </div>

          <Button variant="secondary"
            type="button"
            onClick={() => setIsCreateUserOpen(!isCreateUserOpen)}
            className="shrink-0"
          >
            <UserPlus className="w-4 h-4" />
            <span>{isCreateUserOpen ? 'بستن فرم ایجاد' : 'ایجاد حساب کاربری تست جدید'}</span>
          </Button>
        </div>

        {isCreateUserOpen && (
          <form
            onSubmit={handleCreateTestUser}
            className="mt-3 surface-z2 radius-control p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 border-standard shadow-raised"
          >
            <div>
              <label className="block text-xs font-bold text-role-primary mb-1">نام جنگجو / کاربر</label>
              <TextField
                type="text"
                required
                placeholder="مثال: رستم جنگجو"
                value={newUserName}
                onChange={(e) => setNewUserName(e.target.value)}
                
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-role-primary mb-1">ایمیل یا شماره موبایل</label>
              <TextField
                type="text"
                placeholder="0912... یا test@user.com"
                value={newUserContact}
                onChange={(e) => setNewUserContact(e.target.value)}
                
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-role-primary mb-1">نوع اشتراک اولیه</label>
              <SelectField
                value={newUserPass}
                onChange={(e) => setNewUserPass(e.target.value as 'none' | 'pass')}
              >
                <option value="none">بدون گذرنامه</option>
                <option value="pass">با گذرنامهٔ ۹۰روزه</option>
              </SelectField>
            </div>

            <div className="flex items-end gap-2">
              <label
                className={`flex items-center gap-2 surface-z0 border-standard radius-control px-3 py-2 text-xs text-role-secondary min-h-11 flex-1 ${
                  isCallerSuperAdmin ? 'cursor-pointer' : 'opacity-60 cursor-not-allowed'
                }`}
              >
                <input
                  type="checkbox"
                  checked={newUserIsAdmin}
                  disabled={!isCallerSuperAdmin}
                  onChange={(e) => setNewUserIsAdmin(e.target.checked)}
                  className="accent-brand radius-indicator"
                />
                <span className="text-xs font-bold">
                  {isCallerSuperAdmin ? 'دسترسی مدیر سامانه' : 'دسترسی مدیر (منحصراً توسط سوپر ادمین)'}
                </span>
              </label>

              <Button variant="primary"
                type="submit"
                disabled={isCreatingUser}
                className="shrink-0"
              >
                {isCreatingUser ? 'در حال ثبت...' : 'ثبت کاربر'}
              </Button>
            </div>
          </form>
        )}
      </Card>

      {/* Filter and Search Bar */}
      <Card className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <TextField
            type="text"
            placeholder="جستجو با نام، شماره یا ایمیل..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="ps-9"
          />
          <Search className="w-4 h-4 text-role-muted absolute start-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <OptionButton layout="tab"
            type="button"
            onClick={() => setFilterPass('all')}
            aria-pressed={filterPass === 'all'}
          >
            همه ({toPersianDigits(totals.count)})
          </OptionButton>
          <OptionButton layout="tab"
            type="button"
            onClick={() => setFilterPass('pass')}
            aria-pressed={filterPass === 'pass'}
          >
            <Crown className="w-3.5 h-3.5 text-reward" />
            <span>دارای گذرنامه ({toPersianDigits(totals.passHolders)})</span>
          </OptionButton>
          <OptionButton layout="tab"
            type="button"
            onClick={() => setFilterPass('none')}
            aria-pressed={filterPass === 'none'}
          >
            رایگان ({toPersianDigits(totals.count - totals.passHolders)})
          </OptionButton>

          <Button variant="secondary"
            type="button"
            onClick={() => handleExportComprehensiveCSV('users')}
            className="ms-auto sm:ms-0"
            title="دانلود فایل اکسل دیتابیس کاربران"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            <span>خروجی اکسل</span>
          </Button>
        </div>
      </Card>

      {/* Compact / medium: scrollable table */}
      {!dualPane && (
        <Card flush>
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="surface-z0 text-role-muted border-b border-standard font-bold">
                  <th className="py-3 px-4">کاربر</th>
                  <th className="py-3 px-4">اطلاعات تماس</th>
                  <th className="py-3 px-4">وضعیت اشتراک</th>
                  <th className="py-3 px-4">عملکرد (فصل / روز)</th>
                  <th className="py-3 px-4">پایان گذرنامه</th>
                  <th className="py-3 px-4 text-center">اقدام مدیریتی / سوییچ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-subtle">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 px-4">
                      <EmptyState embedded title="هیچ کاربری با این مشخصات یافت نشد" description="فیلتر یا جستجو را تغییر دهید؛ یا حساب آزمایشی بسازید." />
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((user) => {
                    const isCurrentUser = user.id === currentUser?.id;
                    const hasPass = holdsPass(user);

                    return (
                      <tr key={user.id} className="hover:surface-z2 transition-colors">
                        <td className="py-4 px-4">
                          <div className="flex items-center gap-2">
                            <div className="w-8 h-8 radius-control-sm surface-z2 border-standard inline-flex items-center justify-center font-bold text-role-secondary leading-none">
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
                              <div className="font-bold text-role-primary flex items-center gap-2 flex-wrap">
                                <span>{user.name}</span>
                                {isCurrentUser && (
                                  <span className="text-xs bg-info-subtle text-info px-2 py-0.2 radius-control-sm font-mono">
                                    شما
                                  </span>
                                )}
                                {user.isSuperAdmin ? (
                                  <span className="text-xs bg-reward-subtle text-reward border border-reward-subtle px-2 py-0.5 radius-control-sm font-bold inline-flex items-center gap-0.5 shadow-raised">
                                    <Crown className="w-3 h-3 text-reward" aria-hidden="true" />
                                    <span>سوپر ادمین</span>
                                  </span>
                                ) : user.isAdmin ? (
                                  <span className="text-xs bg-danger-subtle text-danger border border-danger-subtle px-2 py-0.2 radius-control-sm font-bold">
                                    مدیر
                                  </span>
                                ) : null}
                              </div>
                              <span className="text-xs text-role-muted font-mono">{user.id}</span>
                            </div>
                          </div>
                        </td>

                        <td className="py-4 px-4 font-mono text-role-secondary text-xs">
                          {user.phoneNumber || user.email || 'حساب مهمان'}
                        </td>

                        <td className="py-4 px-4">
                          {hasPass ? (
                            <span className="inline-flex items-center gap-1 bg-reward-subtle text-reward border border-reward-subtle px-2 py-0.5 radius-control-sm text-xs font-bold">
                              <Crown className="w-3 h-3 text-reward" />
                              <span>دارای گذرنامه</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 surface-z2 text-role-muted px-2 py-0.5 radius-control-sm text-xs">
                              <span>رونین (رایگان)</span>
                            </span>
                          )}
                        </td>

                        <td className="py-4 px-4 text-role-secondary font-mono text-xs">
                          <span>{toPersianDigits(user.cyclesCount || 0)} فصل</span>
                          <span className="text-role-muted mx-1">/</span>
                          <span>{toPersianDigits(user.logsCount || 0)} روز</span>
                        </td>

                        <td className="py-4 px-4 text-role-muted text-xs">
                          {passEndsAt(user) ? (
                            <span className="text-role-primary font-mono">
                              {new Date(passEndsAt(user)).toLocaleDateString('fa-IR')}
                            </span>
                          ) : (
                            <span className="text-role-muted">—</span>
                          )}
                        </td>

                        <td className="py-4 px-4 text-center">
                          <div className="flex items-center justify-center gap-2 flex-wrap">
                            <UserAdminActions user={user} {...actionProps} />
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Expanded: master–detail dual pane */}
      {dualPane && (
        <div
          id="admin-users-dual-pane"
          className="grid grid-cols-12 gap-4 items-start"
        >
          <Card flush
            id="admin-users-list-pane"
            className="col-span-5 overflow-hidden min-w-0"
            role="listbox"
            aria-label="فهرست کاربران"
          >
            <div className="max-h-scroll-list overflow-y-auto divide-y divide-subtle">
              {filteredUsers.length === 0 ? (
                <EmptyState embedded title="هیچ کاربری با این مشخصات یافت نشد" description="فیلتر یا جستجو را تغییر دهید؛ یا حساب آزمایشی بسازید." />
              ) : (
                filteredUsers.map((user) => {
                  const isSelected = user.id === selectedUserId;
                  const isCurrentUser = user.id === currentUser?.id;
                  return (
                    <RowButton
                      key={user.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => setSelectedUserId(user.id)}
                      className="w-full"
                    >
                      <div className="w-8 h-8 shrink-0 radius-control-sm surface-z2 border-standard inline-flex items-center justify-center font-bold text-role-secondary leading-none">
                        {user.name ? user.name.slice(0, 1) : 'ب'}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-xs text-role-primary truncate flex items-center gap-2">
                          <span className="truncate">{user.name}</span>
                          {isCurrentUser && (
                            <span className="text-xs bg-info-subtle text-info px-2 radius-control-sm font-mono shrink-0">
                              شما
                            </span>
                          )}
                          {holdsPass(user) && <Crown className="w-3 h-3 text-reward shrink-0" />}
                        </div>
                        <p className="text-xs text-role-muted font-mono truncate mt-0.5">
                          {user.phoneNumber || user.email || user.id}
                        </p>
                      </div>
                    </RowButton>
                  );
                })
              )}
            </div>
          </Card>

          <aside
            id="admin-users-detail-pane"
            className="col-span-7 min-w-0"
            aria-live="polite"
          >
            <Card className="layout-sticky-aside space-y-4">
              {!selectedUser ? (
                <p className="text-xs text-role-muted text-center py-10">یک کاربر را از فهرست انتخاب کنید.</p>
              ) : (
                <>
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 shrink-0 radius-control surface-z2 border-standard inline-flex items-center justify-center font-bold text-role-secondary">
                      {selectedUser.name ? selectedUser.name.slice(0, 1) : 'ب'}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <h4 className="font-bold text-sm text-role-primary flex items-center gap-2 flex-wrap">
                        <span>{selectedUser.name}</span>
                        {selectedUser.id === currentUser?.id && (
                          <span className="text-xs surface-z2 text-role-secondary px-2 radius-control-sm">شما</span>
                        )}
                        {selectedUser.isSuperAdmin ? (
                          <span className="text-xs bg-reward-subtle text-reward border border-reward-subtle px-2 py-0.5 radius-control-sm font-bold inline-flex items-center gap-0.5">
                            <Crown className="w-3 h-3 text-reward" aria-hidden="true" />
                            <span>سوپر ادمین</span>
                          </span>
                        ) : selectedUser.isAdmin ? (
                          <span className="text-xs bg-danger-subtle text-danger border border-danger-subtle px-2 radius-control-sm font-bold">
                            مدیر
                          </span>
                        ) : null}
                      </h4>
                      <p className="text-xs text-role-muted font-mono break-all">{selectedUser.id}</p>
                    </div>
                  </div>

                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="surface-z2 radius-control p-3 space-y-1">
                      <dt className="text-xs text-role-muted font-semibold">تماس</dt>
                      <dd className="font-mono text-role-secondary">
                        {selectedUser.phoneNumber || selectedUser.email || 'حساب مهمان'}
                      </dd>
                    </div>
                    <div className="surface-z2 radius-control p-3 space-y-1">
                      <dt className="text-xs text-role-muted font-semibold">اشتراک</dt>
                      <dd className="text-role-primary font-bold">
                        {holdsPass(selectedUser) ? 'دارای گذرنامه' : 'بدون گذرنامه'}
                      </dd>
                    </div>
                    <div className="surface-z2 radius-control p-3 space-y-1">
                      <dt className="text-xs text-role-muted font-semibold">عملکرد</dt>
                      <dd className="font-mono text-role-secondary">
                        {toPersianDigits(selectedUser.cyclesCount || 0)} فصل /{' '}
                        {toPersianDigits(selectedUser.logsCount || 0)} روز
                      </dd>
                    </div>
                    <div className="surface-z2 radius-control p-3 space-y-1">
                      <dt className="text-xs text-role-muted font-semibold">پایان گذرنامه</dt>
                      <dd className="font-mono text-role-primary">
                        {passEndsAt(selectedUser)
                          ? new Date(passEndsAt(selectedUser)).toLocaleDateString('fa-IR')
                          : '—'}
                      </dd>
                    </div>
                  </dl>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <UserAdminActions user={selectedUser} {...actionProps} />
                  </div>
                </>
              )}
            </Card>
          </aside>
        </div>
      )}
      <LoadMoreRow shown={filteredUsers.length} total={matchCount} loading={isLoadingMore} onLoadMore={onLoadMore} />
    </div>
  );
};
