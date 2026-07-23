'use client';

import { Brain, TrendingUp, Smile, Frown, Meh, AlertCircle, Clock } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';

const SENTIMENT_ICON: Record<string, any> = {
  positive: Smile,
  neutral: Meh,
  frustrated: Frown,
  angry: AlertCircle,
};

const SENTIMENT_COLOR: Record<string, string> = {
  positive: 'text-green-500',
  neutral: 'text-blue-500',
  frustrated: 'text-orange-500',
  angry: 'text-red-500',
};

/**
 * #12 AI Support Auto-Responder Dashboard
 * Per §8.11: AI classifies + auto-responds to support tickets.
 *
 * Shows: total analyzed, auto-responded, escalated, avg confidence + response
 * time, breakdown by category + sentiment, and the recent log.
 */
export function AutoResponderPanel() {
  const { data, isLoading } = useQuery({
    queryKey: ['auto-respond-history'],
    queryFn: async () => {
      const res = await fetch('/api/v1/auto-respond/history');
      const json = await res.json();
      return json.data;
    },
  });

  if (isLoading) return <div className="p-8 text-center text-muted-foreground">Loading…</div>;

  const { logs = [], summary = {} } = data ?? {};

  return (
    <div className="space-y-4">
      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card>
          <CardContent className="pt-4">
            <div className="text-xs text-muted-foreground">Total Analyzed</div>
            <div className="text-2xl font-bold tnum mt-1">{summary.totalAnalyzed ?? 0}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="text-xs text-muted-foreground">Auto-Responded</div>
            <div className="text-2xl font-bold tnum mt-1 text-green-500">{summary.autoResponded ?? 0}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="text-xs text-muted-foreground">Escalated to Human</div>
            <div className="text-2xl font-bold tnum mt-1 text-orange-500">{summary.escalated ?? 0}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <div className="text-xs text-muted-foreground">Avg Confidence</div>
            <div className="text-2xl font-bold tnum mt-1">
              {((summary.avgConfidence ?? 0) * 100).toFixed(0)}%
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Breakdowns */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <TrendingUp className="size-4" /> By Category
            </CardTitle>
          </CardHeader>
          <CardContent>
            {Object.entries(summary.byCategory ?? {}).map(([cat, count]: [string, any]) => (
              <div key={cat} className="flex items-center justify-between py-1">
                <span className="text-sm capitalize">{cat}</span>
                <Badge variant="outline" className="tnum">{count}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Brain className="size-4" /> By Sentiment
            </CardTitle>
          </CardHeader>
          <CardContent>
            {Object.entries(summary.bySentiment ?? {}).map(([sent, count]: [string, any]) => {
              const Icon = SENTIMENT_ICON[sent] ?? Meh;
              return (
                <div key={sent} className="flex items-center justify-between py-1">
                  <span className="text-sm flex items-center gap-2 capitalize">
                    <Icon className={`size-4 ${SENTIMENT_COLOR[sent]}`} />
                    {sent}
                  </span>
                  <Badge variant="outline" className="tnum">{count}</Badge>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Recent log */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="size-4" /> Recent Analyses
          </CardTitle>
        </CardHeader>
        <CardContent>
          {logs.length > 0 ? (
            <ScrollArea className="h-[300px]">
              <div className="space-y-2">
                {logs.map((l: any) => {
                  const Icon = SENTIMENT_ICON[l.sentiment] ?? Meh;
                  return (
                    <div key={l.id} className="flex items-center justify-between p-2 rounded-lg bg-muted/50">
                      <div className="flex items-center gap-3">
                        <Icon className={`size-4 ${SENTIMENT_COLOR[l.sentiment]}`} />
                        <div>
                          <div className="text-sm">
                            Ticket <code className="font-mono text-xs">{l.ticketId}</code> · <span className="capitalize">{l.category}</span>
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {(l.confidence * 100).toFixed(0)}% confidence · {l.responseTimeMs ?? 0}ms · {l.modelVersion}
                          </div>
                        </div>
                      </div>
                      <div className="flex gap-1">
                        {l.autoResponded && <Badge variant="success" className="text-xs">Auto</Badge>}
                        {l.escalatedToHuman && <Badge variant="warning" className="text-xs">Escalated</Badge>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </ScrollArea>
          ) : (
            <div className="text-sm text-muted-foreground py-4 text-center">No analyses yet.</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
