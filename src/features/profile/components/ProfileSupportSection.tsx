import React from 'react';
import { SUPPORT_CONTACT_CHANNELS } from '../../../data/moreTabData';
import {
  Headphones,
  Send,
  Radio,
  Mail,
  ExternalLink,
  Info,
} from 'lucide-react';

const CHANNEL_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  Send,
  Radio,
  Mail,
  Headphones,
  ExternalLink,
  Info,
};

export const ProfileSupportSection: React.FC = () => (
            <div className="space-y-4">
              <div className="surface-z1 border-standard radius-modal p-5 sm:p-6 shadow-subtle space-y-5">
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 radius-card surface-z2 flex items-center justify-center text-role-secondary shrink-0">
                    <Headphones className="w-5 h-5 text-role-secondary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm sm:text-base font-bold text-role-primary">
                      ارتباط با پشتیبانی و جامعه بوشیدو
                    </h3>
                    <p className="text-micro text-role-secondary mt-0.5 leading-relaxed">
                      دریافت راهنمایی، گزارش مشکلات یا ارتباط مستقیم با تیم توسعه
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {SUPPORT_CONTACT_CHANNELS.map(ch => (
                    <div
                      key={ch.channel}
                      className="surface-z2 border-standard radius-card p-4 flex flex-col justify-between space-y-3"
                    >
                      <div className="space-y-2.5">
                        {/* RTL Header: Right=Brand Icon + Title, Left=Channel Badge */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 radius-component flex items-center justify-center shrink-0">
                              {ch.iconName === 'Send' && (
                                <div className="w-8 h-8 radius-component bg-blue-subtle border border-blue-subtle flex items-center justify-center text-blue shadow-xs">
                                  <Send className="w-4 h-4" />
                                </div>
                              )}
                              {ch.iconName === 'Radio' && (
                                <div className="w-8 h-8 radius-component bg-rose-subtle border border-rose-subtle flex items-center justify-center text-rose shadow-xs">
                                  <Radio className="w-4 h-4" />
                                </div>
                              )}
                              {ch.iconName === 'Mail' && (
                                <div className="w-8 h-8 radius-component bg-amber-subtle border border-amber-subtle flex items-center justify-center text-amber shadow-xs">
                                  <Mail className="w-4 h-4" />
                                </div>
                              )}
                            </div>
                            <h4 className="text-xs sm:text-sm font-bold text-role-primary truncate">
                              {ch.title}
                            </h4>
                          </div>

                          <span className="text-micro font-mono text-role-muted surface-z3 px-2.5 py-0.5 radius-capsule shrink-0 select-none pointer-events-none">
                            {ch.channel}
                          </span>
                        </div>

                        <p className="text-micro text-role-secondary leading-relaxed text-right">
                          {ch.description}
                        </p>
                      </div>

                      <div className="pt-2 border-t border-subtle space-y-2">
                        <div className="text-xs font-mono font-bold text-role-primary text-left" dir="ltr">
                          {ch.value}
                        </div>
                        {ch.link && (
                          <a
                            href={ch.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-contract-secondary w-full py-2.5 min-h-[44px] radius-card text-xs font-bold flex items-center justify-center gap-1.5 focus-ring-tactical"
                          >
                            <span>{ch.actionLabel}</span>
                            <ExternalLink className="w-3 h-3 text-role-muted" />
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="surface-z2 p-4 radius-card flex items-start gap-3">
                  <Info className="w-4 h-4 text-role-muted shrink-0 mt-0.5" />
                  <p className="text-xs text-role-secondary leading-relaxed text-right">
                    زمان پاسخ‌گویی پشتیبانی معمولاً در کمتر از ۲ ساعت کاری است. همچنین می‌توانید با ذخیره خروجی پشتیبان، داده‌های خود را همیشه در امان نگه دارید.
                  </p>
                </div>
              </div>
            </div>
);
