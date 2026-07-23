'use client';

import { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Send, ArrowUpCircle, CheckCircle2, Mail } from 'lucide-react';
import { useLocale } from './locale-provider';
import { useMotionPrefs } from './motion-provider';
import { useSupportTickets, useCustomers } from '@/lib/hooks';
import { type SupportTicket } from '@/lib/mock-data';
import { TicketStatusBadge, TicketPriorityBadge } from './status-badges';
import { formatRelative, formatDateTime } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { ScrollArea } from '@/components/ui/scroll-area';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

export function SupportView() {
  const { t, locale } = useLocale();
  const { reducedMotion } = useMotionPrefs();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reply, setReply] = useState('');

  // Server-side ticket list + customer lookup — replaces the old `supportTickets`
  // and `customers` array imports. The tickets hook orders by updatedAt desc; we
  // re-sort client-side by priority to match the original inbox UX.
  const { data: ticketData, isLoading } = useSupportTickets({ page: 1, limit: 100 });
  const supportTickets: SupportTicket[] = ticketData?.items ?? [];
  const { data: customerData } = useCustomers({ page: 1, limit: 100 });
  const customers = customerData?.items ?? [];

  // Auto-select the first ticket once data loads — preserves the original
  // `useState(supportTickets[0]?.id ?? null)` initial-selection behavior.
  useEffect(() => {
    if (!selectedId && supportTickets.length > 0) {
      setSelectedId(supportTickets[0].id);
    }
  }, [selectedId, supportTickets]);

  const selected = selectedId ? supportTickets.find((tk) => tk.id === selectedId) ?? null : null;
  const customer = selected ? customers.find((c: any) => c.id === selected.customerId) ?? null : null;

  const sortedTickets = useMemo(() => {
    return [...supportTickets].sort((a, b) => {
      const priority = { URGENT: 0, HIGH: 1, NORMAL: 2, LOW: 3 };
      return priority[a.priority] - priority[b.priority];
    });
  }, [supportTickets]);

  function sendReply() {
    if (!reply.trim()) return;
    setReply('');
    toast.success('Reply sent (demo)');
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 h-[calc(100vh-12rem)] min-h-[600px]">
      {/* Inbox list */}
      <div className="surface-card overflow-hidden flex flex-col">
        <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between">
          <div>
            <h3 className="font-semibold">{t('support.title')}</h3>
            <p className="text-xs text-[var(--muted-foreground)]">{t('support.count', { count: sortedTickets.length })}</p>
          </div>
          <Button size="sm" variant="ghost" className="rounded-full gap-2" onClick={() => toast.info('New ticket (demo)')}>
            <Plus className="size-4" />
            <span className="hidden sm:inline">{t('support.new')}</span>
          </Button>
        </div>
        <ScrollArea className="flex-1">
          {isLoading ? (
            <div className="p-8 text-center text-[var(--muted-foreground)]">Loading…</div>
          ) : (
            <ul>
              {sortedTickets.map((ticket, i) => {
                const active = selectedId === ticket.id;
                const c = customers.find((cu: any) => cu.id === ticket.customerId);
                return (
                  <motion.li
                    key={ticket.id}
                    initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.02 }}
                  >
                    <button
                      onClick={() => setSelectedId(ticket.id)}
                      className={cn(
                        'w-full text-start px-4 py-3 border-b border-[var(--border)] transition-colors flex gap-3',
                        active ? 'bg-[var(--accent)]' : 'hover:bg-[var(--accent)]/40'
                      )}
                    >
                      <span className="text-xl shrink-0">{c?.countryFlag}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm font-medium truncate">{ticket.subject}</span>
                          <TicketPriorityBadge priority={ticket.priority} />
                        </div>
                        <div className="text-xs text-[var(--muted-foreground)] truncate mt-0.5">
                          {c?.name ?? c?.email}
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <TicketStatusBadge status={ticket.status} />
                          <span className="text-xs text-[var(--muted-foreground)] tnum">
                            {formatRelative(ticket.updatedAt, locale)}
                          </span>
                        </div>
                      </div>
                    </button>
                  </motion.li>
                );
              })}
            </ul>
          )}
        </ScrollArea>
      </div>

      {/* Thread */}
      <div className="lg:col-span-2 surface-card overflow-hidden flex flex-col">
        {selected && customer ? (
          <>
            <div className="px-6 py-4 border-b border-[var(--border)]">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display font-bold text-lg">{selected.subject}</h3>
                  <div className="text-xs text-[var(--muted-foreground)] mt-1 flex items-center gap-2">
                    <span>{customer.countryFlag}</span>
                    <span>{customer.name} · {customer.email}</span>
                    <span>·</span>
                    <span className="tnum">{formatDateTime(selected.createdAt, locale)}</span>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" className="rounded-full gap-2" onClick={() => toast.info('Escalated (demo)')}>
                    <ArrowUpCircle className="size-3.5" /> {t('support.escalate')}
                  </Button>
                  <Button size="sm" className="rounded-full gap-2" onClick={() => toast.success('Resolved (demo)')}>
                    <CheckCircle2 className="size-3.5" /> {t('support.resolve')}
                  </Button>
                </div>
              </div>
            </div>

            <ScrollArea className="flex-1 px-6 py-4">
              <div className="space-y-4">
                {selected.messages.map((msg, i) => {
                  const fromCustomer = msg.from === 'customer';
                  return (
                    <motion.div
                      key={i}
                      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.04 }}
                      className={cn('flex gap-3', fromCustomer ? '' : 'flex-row-reverse')}
                    >
                      <Avatar className="size-9 rounded-2xl shrink-0">
                        <AvatarFallback className={cn(
                          'rounded-2xl font-display font-bold text-xs',
                          fromCustomer
                            ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                            : 'bg-gradient-to-br from-[var(--primary)] to-[#0B5BB5] text-white'
                        )}>
                          {fromCustomer
                            ? customer.name?.split(' ').map((n) => n[0]).join('').slice(0, 2)
                            : 'AG'}
                        </AvatarFallback>
                      </Avatar>
                      <div className={cn('max-w-[80%] rounded-2xl p-3', fromCustomer ? 'bg-[var(--muted)]/60' : 'bg-[var(--primary)] text-white')}>
                        <div className="text-sm leading-relaxed">{msg.body}</div>
                        <div className={cn('text-[10px] mt-1 tnum', fromCustomer ? 'text-[var(--muted-foreground)]' : 'text-white/70')}>
                          {formatDateTime(msg.at, locale)}
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </ScrollArea>

            <div className="border-t border-[var(--border)] p-4 flex gap-2">
              <Textarea
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                placeholder={`${t('support.reply')}…`}
                className="rounded-2xl min-h-[44px] max-h-32 resize-none"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    sendReply();
                  }
                }}
              />
              <Button className="rounded-2xl size-11 p-0" onClick={sendReply} disabled={!reply.trim()} aria-label={t('support.reply')}>
                <Send className="size-4 flip-rtl" />
              </Button>
            </div>
          </>
        ) : (
          <div className="flex-1 grid place-items-center text-[var(--muted-foreground)]">
            <div className="text-center">
              <Mail className="size-12 mx-auto mb-2 opacity-50" />
              <p className="text-sm">Select a ticket to view</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
