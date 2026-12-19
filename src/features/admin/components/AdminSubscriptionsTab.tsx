import React from 'react';
import { AdminSubscriptionItem } from '../../../../shared/types';
import { toPersianDigits } from '../../../../shared/utils/numberUtils';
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

import { Button } from '../../../design-system';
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
                <div className="surface-z1 border-standard radius-container p-4 flex flex-col justify-between shadow-raised">
                  <div className="flex items-center justify-between text-xs text-role-secondary">
                    <span>مجموع درآمد واریزی</span>
                    <Coins className="w-4 h-4 text-role-secondary" aria-hidden="true" />
                  </div>
                  <div className="mt-3">
                    <span className="text-2xl font-bold text-role-primary font-mono">
                      {toPersianDigits(totalRev.toLocaleString('fa-IR'))}
                    </span>
                    <span className="text-xs text-role-muted ms-2">تومان</span>
                  </div>
                </div>

                <div className="surface-z1 border-standard radius-container p-4 flex flex-col justify-between shadow-raised">
                  <div className="flex items-center justify-between text-xs text-role-secondary">
                    <span>تراکنش‌های موفق</span>
                    <CheckCircle2 className="w-4 h-4 text-success" />
                  </div>
                  <div className="mt-3">
                    <span className="text-2xl font-bold text-role-primary font-mono">
                      {toPersianDigits(successfulSubs.length)}
                    </span>
                    <span className="text-xs text-role-muted ms-2">از {toPersianDigits(subscriptions.length)} تراکنش</span>
                  </div>
                </div>

                <div className="surface-z1 border-standard radius-container p-4 flex flex-col justify-between shadow-raised">
                  <div className="flex items-center justify-between text-xs text-role-secondary">
                    <span>نرخ موفقیت درگاه</span>
                    <Activity className="w-4 h-4 text-role-muted" />
                  </div>
                  <div className="mt-3">
                    <span className="text-2xl font-bold text-role-primary font-mono">
                      {toPersianDigits(successRate)}٪
                    </span>
                    <span className="text-xs text-role-muted ms-2">پرداخت موفق</span>
                  </div>
                </div>

                <div className="surface-z1 border-standard radius-container p-4 flex flex-col justify-between shadow-raised">
                  <div className="flex items-center justify-between text-xs text-role-secondary">
                    <span>میانگین ارزش سفارش</span>
                    <CreditCard className="w-4 h-4 text-role-muted" />
                  </div>
                  <div className="mt-3">
                    <span className="text-2xl font-bold text-role-primary font-mono">
                      {toPersianDigits(avgTicket.toLocaleString('fa-IR'))}
                    </span>
                    <span className="text-xs text-role-muted ms-2">تومان</span>
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="surface-z1 border-standard radius-container overflow-hidden shadow-raised">
            <div className="p-4 surface-z0 border-b border-standard flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <span className="font-bold text-xs text-role-primary block">
                  گزارش تراکنش‌های درگاه پرداخت (زرین‌پال / شاپرک)
                </span>
                <span className="text-xs text-role-muted font-mono mt-0.5 block">
                  {toPersianDigits(subscriptions.length)} تراکنش ثبت‌شده در پایگاه داده
                </span>
              </div>
              <Button variant="secondary"
                type="button"
                onClick={() => handleExportComprehensiveCSV('subscriptions')}
                className="min-h-9 text-xs font-bold px-3 py-2 inline-flex items-center gap-2 focus-ring-tactical"
                title="دانلود فایل اکسل تراکنش‌های مالی"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                <span>خروجی اکسل تراکنش‌ها</span>
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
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
                <tbody className="divide-y divide-subtle font-mono">
                  {subscriptions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 px-4 font-sans">
                        <div className="surface-z2 border border-dashed border-standard radius-container p-6 text-center space-y-2">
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
                        <td className="py-4 px-4 text-role-primary font-bold text-xs">
                          {sub.authority}
                        </td>
                        <td className="py-4 px-4 text-role-secondary text-xs">
                          {sub.refId || '—'}
                        </td>
                        <td className="py-4 px-4 text-role-primary font-bold text-xs">
                          {toPersianDigits(sub.amount.toLocaleString())} تومان
                        </td>
                        <td className="py-4 px-4 text-role-secondary font-sans text-xs">
                          {sub.planId === 'samurai_annual' ? 'سالانه دلاوران' : 'فصل ۹۰ روزه VIP'}
                        </td>
                        <td className="py-4 px-4 text-role-muted text-xs">
                          {sub.cardPan || '—'}
                        </td>
                        <td className="py-4 px-4">
                          {sub.status === 'SUCCESS' ? (
                            <span className="inline-flex items-center gap-1 bg-success-subtle text-success border border-success-subtle px-2 py-0.5 radius-control-sm text-xs font-sans font-bold">
                              <CheckCircle2 className="w-3 h-3 text-success" />
                              موفق
                            </span>
                          ) : sub.status === 'FAILED' ? (
                            <span className="inline-flex items-center gap-1 bg-danger-subtle text-danger border border-danger-subtle px-2 py-0.5 radius-control-sm text-xs font-sans font-bold">
                              <AlertCircle className="w-3 h-3 text-danger" />
                              ناموفق
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 surface-z2 text-role-secondary border border-standard px-2 py-0.5 radius-control-sm text-xs font-sans font-bold">
                              <Clock className="w-3 h-3 text-role-secondary" />
                              در انتظار تایید
                            </span>
                          )}
                        </td>
                        <td className="py-4 px-4 text-role-muted text-xs font-sans">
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
