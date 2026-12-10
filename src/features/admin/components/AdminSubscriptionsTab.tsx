import React from 'react';
import { AdminSubscriptionItem } from '../../../types';
import { toPersianDigits } from '../../../shared/utils/numberUtils';
import {
  Coins,
  Download,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Clock,
  Activity,
  CreditCard,
} from 'lucide-react';

export interface AdminSubscriptionsTabProps {
  subscriptions: AdminSubscriptionItem[];
  handleExportComprehensiveCSV: (type: 'users' | 'subscriptions') => void;
}

export const AdminSubscriptionsTab: React.FC<AdminSubscriptionsTabProps> = ({
  subscriptions,
  handleExportComprehensiveCSV,
}) => (
        <div className="space-y-4 animate-in fade-in duration-200">
          {/* Financial Key Performance Metrics */}
          {(() => {
            const successfulSubs = subscriptions.filter(s => s.status === 'SUCCESS');
            const totalRev = successfulSubs.reduce((acc, s) => acc + (s.amount || 0), 0);
            const successRate = subscriptions.length > 0 ? Math.round((successfulSubs.length / subscriptions.length) * 100) : 100;
            const avgTicket = successfulSubs.length > 0 ? Math.round(totalRev / successfulSubs.length) : 0;

            return (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="surface-z1 border-standard radius-card p-4 flex flex-col justify-between shadow-subtle">
                  <div className="flex items-center justify-between text-xs text-role-secondary">
                    <span>مجموع درآمد واریزی</span>
                    <Coins className="w-4 h-4 text-emerald" />
                  </div>
                  <div className="mt-3">
                    <span className="text-xl sm:text-2xl font-black text-emerald font-mono">
                      {toPersianDigits(totalRev.toLocaleString('fa-IR'))}
                    </span>
                    <span className="text-xs text-role-muted mr-1.5">تومان</span>
                  </div>
                </div>

                <div className="surface-z1 border-standard radius-card p-4 flex flex-col justify-between shadow-subtle">
                  <div className="flex items-center justify-between text-xs text-role-secondary">
                    <span>تراکنش‌های موفق</span>
                    <CheckCircle2 className="w-4 h-4 text-emerald" />
                  </div>
                  <div className="mt-3">
                    <span className="text-xl sm:text-2xl font-black text-role-primary font-mono">
                      {toPersianDigits(successfulSubs.length)}
                    </span>
                    <span className="text-xs text-role-muted mr-1.5">از {toPersianDigits(subscriptions.length)} تراکنش</span>
                  </div>
                </div>

                <div className="surface-z1 border-standard radius-card p-4 flex flex-col justify-between shadow-subtle">
                  <div className="flex items-center justify-between text-xs text-role-secondary">
                    <span>نرخ موفقیت درگاه</span>
                    <Activity className="w-4 h-4 text-blue" />
                  </div>
                  <div className="mt-3">
                    <span className="text-xl sm:text-2xl font-black text-blue font-mono">
                      {toPersianDigits(successRate)}٪
                    </span>
                    <span className="text-xs text-role-muted mr-1.5">پرداخت موفق</span>
                  </div>
                </div>

                <div className="surface-z1 border-standard radius-card p-4 flex flex-col justify-between shadow-subtle">
                  <div className="flex items-center justify-between text-xs text-role-secondary">
                    <span>میانگین ارزش سفارش</span>
                    <CreditCard className="w-4 h-4 text-orange" />
                  </div>
                  <div className="mt-3">
                    <span className="text-xl sm:text-2xl font-black text-role-primary font-mono">
                      {toPersianDigits(avgTicket.toLocaleString('fa-IR'))}
                    </span>
                    <span className="text-xs text-role-muted mr-1.5">تومان</span>
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="surface-z1 border-standard radius-card overflow-hidden shadow-subtle">
            <div className="p-4 surface-z0 border-b border-standard flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <span className="font-bold text-xs text-role-primary block">
                  گزارش تراکنش‌های درگاه پرداخت (زرین‌پال / شاپرک)
                </span>
                <span className="text-micro text-role-muted font-mono mt-0.5 block">
                  {toPersianDigits(subscriptions.length)} تراکنش ثبت‌شده در پایگاه داده
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleExportComprehensiveCSV('subscriptions')}
                className="surface-z2 hover:bg-surface-elevated text-role-primary border-standard text-xs font-bold px-3 py-1.5 radius-component flex items-center gap-1.5 transition-colors cursor-pointer"
                title="دانلود فایل اکسل تراکنش‌های مالی"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald" />
                <span>خروجی اکسل تراکنش‌ها</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="surface-z0 text-role-muted border-b border-standard font-bold">
                    <th className="py-3 px-4" title="Authority">شناسه تراکنش</th>
                    <th className="py-3 px-4" title="RefId">کد پیگیری بانکی</th>
                    <th className="py-3 px-4">مبلغ (تومان)</th>
                    <th className="py-3 px-4">طرح اشتراک</th>
                    <th className="py-3 px-4">شماره کارت</th>
                    <th className="py-3 px-4">وضعیت</th>
                    <th className="py-3 px-4">تاریخ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-subtle)] font-mono">
                  {subscriptions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 px-4 font-sans">
                        <div className="surface-z2 border border-dashed border-standard radius-card p-6 text-center space-y-1.5">
                          <p className="text-sm font-bold text-role-primary">هنوز تراکنشی ثبت نشده</p>
                          <p className="text-xs text-role-muted leading-relaxed">
                            پس از خرید اشتراک، تراکنش‌های درگاه اینجا ظاهر می‌شود.
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    subscriptions.map(sub => (
                      <tr key={sub.id} className="hover:surface-z2 transition-colors">
                        <td className="py-3.5 px-4 text-role-primary font-bold text-micro">
                          {sub.authority}
                        </td>
                        <td className="py-3.5 px-4 text-role-secondary text-micro">
                          {sub.refId || '—'}
                        </td>
                        <td className="py-3.5 px-4 text-emerald font-bold text-micro">
                          {toPersianDigits(sub.amount.toLocaleString())} تومان
                        </td>
                        <td className="py-3.5 px-4 text-role-secondary font-sans text-micro">
                          {sub.planId === 'samurai_annual' ? 'سالانه دلاوران' : 'فصل ۹۰ روزه VIP'}
                        </td>
                        <td className="py-3.5 px-4 text-role-muted text-micro">
                          {sub.cardPan || '—'}
                        </td>
                        <td className="py-3.5 px-4">
                          {sub.status === 'SUCCESS' ? (
                            <span className="inline-flex items-center gap-1 bg-emerald-subtle text-emerald border border-emerald-subtle px-2 py-0.5 radius-badge text-micro font-sans font-bold">
                              <CheckCircle2 className="w-3 h-3 text-emerald" />
                              موفق
                            </span>
                          ) : sub.status === 'FAILED' ? (
                            <span className="inline-flex items-center gap-1 bg-alert-subtle text-alert border border-alert-subtle px-2 py-0.5 radius-badge text-micro font-sans font-bold">
                              <AlertCircle className="w-3 h-3 text-alert" />
                              ناموفق
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 surface-z2 text-role-secondary border border-standard px-2 py-0.5 radius-badge text-micro font-sans font-bold">
                              <Clock className="w-3 h-3 text-role-secondary" />
                              در انتظار تایید
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-role-muted text-micro font-sans">
                          {new Date(sub.createdAt).toLocaleDateString('fa-IR')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
);
