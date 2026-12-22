import React from 'react';
import { AdminGrowth, AdminSubscriptionItem } from '../../../../shared/types';
import { getPlanById } from '../../../../shared/config/plans';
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

import { Button, Card, EmptyState } from '../../../design-system';
import { LoadMoreRow } from './AdminUsersTab';
export interface AdminSubscriptionsTabProps {
  subscriptions: AdminSubscriptionItem[];
  totals: AdminGrowth['totals'];
  totalRevenueToman: number;
  isLoadingMore: boolean;
  onLoadMore: () => void;
  handleExportComprehensiveCSV: (type: 'users' | 'subscriptions') => void;
}

export const AdminSubscriptionsTab: React.FC<AdminSubscriptionsTabProps> = ({
  subscriptions,
  totals,
  totalRevenueToman,
  isLoadingMore,
  onLoadMore,
  handleExportComprehensiveCSV,
}) => (
        <div className="space-y-4 animate-in fade-in duration-200">
          {/* Financial Key Performance Metrics */}
          {(() => {
            const { transactions, paidTransactions } = totals;
            const successRate = transactions > 0 ? Math.round((paidTransactions / transactions) * 100) : 100;
            const avgTicket = paidTransactions > 0 ? Math.round(totalRevenueToman / paidTransactions) : 0;

            return (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <Card className="flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs text-role-secondary">
                    <span>مجموع درآمد واریزی</span>
                    <Coins className="w-4 h-4 text-role-secondary" aria-hidden="true" />
                  </div>
                  <div className="mt-3">
                    <span className="text-2xl font-bold text-role-primary font-mono">
                      {toPersianDigits(totalRevenueToman.toLocaleString('fa-IR'))}
                    </span>
                    <span className="text-xs text-role-muted ms-2">تومان</span>
                  </div>
                </Card>

                <Card className="flex flex-col justify-between">
                  <div className="flex items-center justify-between text-xs text-role-secondary">
                    <span>تراکنش‌های موفق</span>
                    <CheckCircle2 className="w-4 h-4 text-success" />
                  </div>
                  <div className="mt-3">
                    <span className="text-2xl font-bold text-role-primary font-mono">
                      {toPersianDigits(paidTransactions)}
                    </span>
                    <span className="text-xs text-role-muted ms-2">از {toPersianDigits(transactions)} تراکنش</span>
                  </div>
                </Card>

                <Card className="flex flex-col justify-between">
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
                </Card>

                <Card className="flex flex-col justify-between">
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
                </Card>
              </div>
            );
          })()}

          <Card flush>
            <div className="p-4 surface-z0 border-b border-standard flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <span className="font-bold text-xs text-role-primary block">
                  گزارش تراکنش‌های درگاه پرداخت (زرین‌پال / شاپرک)
                </span>
                <span className="text-xs text-role-muted font-mono mt-0.5 block">
                  {toPersianDigits(totals.transactions)} تراکنش ثبت‌شده در پایگاه داده
                </span>
              </div>
              <Button variant="secondary"
                type="button"
                onClick={() => handleExportComprehensiveCSV('subscriptions')}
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
                        <EmptyState embedded title="هنوز تراکنشی ثبت نشده" description="پس از خرید اشتراک، تراکنش‌های درگاه اینجا ظاهر می‌شود." />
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
                          {getPlanById(sub.planId)?.titleFa ?? sub.planId}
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
          </Card>
          <LoadMoreRow shown={subscriptions.length} total={totals.transactions} loading={isLoadingMore} onLoadMore={onLoadMore} />
        </div>
);
