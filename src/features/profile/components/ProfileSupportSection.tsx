import React from 'react';
import { SUPPORT_CONTACT_CHANNELS } from '../../../data/moreTabData';
import { ButtonLink, Card, Badge } from '../../../design-system';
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
              <Card className="space-y-5">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 radius-container surface-z2 flex items-center justify-center text-role-secondary shrink-0">
                    <Headphones className="w-5 h-5 text-role-secondary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-base font-bold text-role-primary">
                      ارتباط با پشتیبانی و جامعه بوشیدو
                    </h3>
                    <p className="text-xs text-role-secondary mt-0.5 leading-relaxed">
                      دریافت راهنمایی، گزارش مشکلات یا ارتباط مستقیم با تیم توسعه
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 @md:grid-cols-2 @2xl:grid-cols-3 gap-3">
                  {SUPPORT_CONTACT_CHANNELS.map(ch => (
                    <Card nested
                      key={ch.channel}
                      className="flex flex-col justify-between space-y-3"
                    >
                      <div className="space-y-2">
                        {/* RTL Header: Right=Brand Icon + Title, Left=Channel Badge */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-8 h-8 radius-control flex items-center justify-center shrink-0">
                              {ch.iconName === 'Send' && (
                                <div className="w-8 h-8 radius-control bg-info-subtle border border-info-subtle flex items-center justify-center text-info shadow-raised">
                                  <Send className="w-4 h-4" />
                                </div>
                              )}
                              {ch.iconName === 'Radio' && (
                                <div className="w-8 h-8 radius-control surface-z2 border-standard flex items-center justify-center text-brand shadow-raised">
                                  <Radio className="w-4 h-4" />
                                </div>
                              )}
                              {ch.iconName === 'Mail' && (
                                <div className="w-8 h-8 radius-control bg-reward-subtle border border-reward-subtle flex items-center justify-center text-reward shadow-raised">
                                  <Mail className="w-4 h-4" />
                                </div>
                              )}
                            </div>
                            <h4 className="text-sm font-bold text-role-primary truncate">
                              {ch.title}
                            </h4>
                          </div>

                          <Badge className="shrink-0">
                            {ch.channel}
                          </Badge>
                        </div>

                        <p className="text-xs text-role-secondary leading-relaxed text-start">
                          {ch.description}
                        </p>
                      </div>

                      <div className="pt-2 border-t border-subtle space-y-2">
                        <div className="text-xs font-mono font-bold text-role-primary text-left" dir="ltr">
                          {ch.value}
                        </div>
                        {ch.link && (
                          <ButtonLink
                            href={ch.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full"
                          >
                            <span>{ch.actionLabel}</span>
                            <ExternalLink className="w-3 h-3 text-role-muted" />
                          </ButtonLink>
                        )}
                      </div>
                    </Card>
                  ))}
                </div>
              </Card>
            </div>
);
