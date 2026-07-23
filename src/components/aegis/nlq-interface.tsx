'use client';

import { useState } from 'react';
import { Sparkles, Send, Clock, AlertCircle, History } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

/**
 * #11 NLQ (Natural Language Query) Interface
 *
 * Cross-platform Ctrl+K / Cmd+K palette (works on Windows/Linux/macOS).
 *
 * The translator classifies the user's natural-language query into an intent
 * (revenue, churn, licenses, machines, wallet, security) and executes the
 * corresponding API call, returning a human-readable summary.
 *
 * SECURITY: Destructive verbs (delete, drop, update) are blocked and require
 * explicit confirmation via a separate endpoint.
 */
export function NlqInterface() {
  const qc = useQueryClient();
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<any>(null);

  const history = useQuery({
    queryKey: ['nlq-history'],
    queryFn: async () => {
      const res = await fetch('/api/v1/nlq/history?limit=10');
      const json = await res.json();
      return json.data.queries;
    },
  });

  const ask = useMutation({
    mutationFn: async (q: string) => {
      const res = await fetch('/api/v1/nlq/query', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query: q, execute: true }),
      });
      return res.json();
    },
    onSuccess: (data) => {
      setResult(data.data);
      qc.invalidateQueries({ queryKey: ['nlq-history'] });
      if (!data.data.success) {
        toast.error('Query failed', { description: data.data.errorMessage });
      } else if (data.data.intent === 'blocked') {
        toast.warning('Query blocked', { description: data.data.errorMessage });
      } else {
        toast.success(`Intent: ${data.data.intent} · ${data.data.executionMs}ms`);
      }
    },
  });

  const SAMPLE_QUERIES = [
    'What is our current MRR?',
    'Show me churned customers this quarter',
    'List all tamper signals',
    'What is the total wallet balance?',
    'Show me all licenses',
  ];

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="size-4" /> Ask Aegis
            <Badge variant="outline" className="text-xs ml-auto">
              <kbd className="font-mono">Ctrl</kbd>+<kbd className="font-mono">K</kbd>
              <span className="mx-1">/</span>
              <kbd className="font-mono">⌘</kbd>+<kbd className="font-mono">K</kbd>
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-2">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && query.trim()) ask.mutate(query);
              }}
              placeholder="Ask in plain English — e.g. 'show me churned customers this quarter'"
              className="flex-1"
            />
            <Button onClick={() => query.trim() && ask.mutate(query)} disabled={!query.trim() || ask.isPending}>
              <Send className="size-4" />
              Ask
            </Button>
          </div>

          <div className="flex flex-wrap gap-1">
            {SAMPLE_QUERIES.map((q) => (
              <button
                key={q}
                onClick={() => { setQuery(q); ask.mutate(q); }}
                className="text-xs px-2 py-1 rounded-full bg-muted hover:bg-muted/70 text-muted-foreground transition-colors"
              >
                {q}
              </button>
            ))}
          </div>

          {result && (
            <div className="p-4 rounded-lg bg-muted/50 space-y-2">
              <div className="flex items-center justify-between">
                <Badge variant={result.success ? 'success' : result.intent === 'blocked' ? 'warning' : 'destructive'}>
                  {result.intent}
                </Badge>
                <span className="text-xs text-muted-foreground tnum">{result.executionMs}ms · {result.rowCount} rows</span>
              </div>
              {result.translatedApi && (
                <code className="block text-xs font-mono bg-zinc-950 text-zinc-100 p-2 rounded-md">
                  GET {result.translatedApi}
                </code>
              )}
              {result.resultSummary && (
                <div className="text-sm">{result.resultSummary}</div>
              )}
              {result.errorMessage && (
                <div className="text-sm text-red-500 flex items-center gap-2">
                  <AlertCircle className="size-4" /> {result.errorMessage}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* History */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="size-4" /> Recent Queries
          </CardTitle>
        </CardHeader>
        <CardContent>
          {history.data?.length > 0 ? (
            <ScrollArea className="h-[300px]">
              <div className="space-y-2">
                {history.data.map((q: any) => (
                  <div key={q.id} className="p-2 rounded-lg bg-muted/50">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium truncate">{q.query}</span>
                      <Badge variant={q.success ? 'success' : 'destructive'} className="text-xs ml-2 shrink-0">
                        {q.success ? `${q.executionMs}ms` : 'failed'}
                      </Badge>
                    </div>
                    {q.resultSummary && (
                      <div className="text-xs text-muted-foreground mt-1 truncate">{q.resultSummary}</div>
                    )}
                    <div className="text-xs text-muted-foreground mt-1">
                      {new Date(q.createdAt).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
          ) : (
            <div className="text-sm text-muted-foreground py-4 text-center">No queries yet.</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
