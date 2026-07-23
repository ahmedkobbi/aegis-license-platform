'use client';

import { useState } from 'react';
import { KeyRound, Copy, Check, FileCode2, Loader2 } from 'lucide-react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { toast } from 'sonner';

const LANGUAGES = [
  { id: 'typescript', label: 'TypeScript', ext: '.ts' },
  { id: 'python', label: 'Python', ext: '.py' },
  { id: 'go', label: 'Go', ext: '.go' },
  { id: 'rust', label: 'Rust', ext: '.rs' },
  { id: 'java', label: 'Java', ext: '.java' },
  { id: 'csharp', label: 'C#', ext: '.cs' },
] as const;

/**
 * #5 Multi-Language SDK Generation Panel
 * Per §8.7: "Multi-Language SDK Generation — TS/Python/Go/Rust/Java/C#."
 */
export function SdkGeneratorPanel() {
  const [language, setLanguage] = useState<typeof LANGUAGES[number]['id']>('typescript');
  const [version, setVersion] = useState('3.4.1');
  const [generated, setGenerated] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const builds = useQuery({
    queryKey: ['sdk-builds'],
    queryFn: async () => {
      const res = await fetch('/api/v1/sdk/builds');
      const json = await res.json();
      return json.data.builds;
    },
  });

  const generate = useMutation({
    mutationFn: async (input: { language: string; version: string }) => {
      const res = await fetch('/api/v1/sdk/generate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) throw new Error('Generation failed');
      return res.json();
    },
    onSuccess: (data) => {
      setGenerated(data.data.code);
      toast.success(`SDK generated`, { description: `${data.data.build.language} v${data.data.build.version} — ${data.data.build.sizeBytes} bytes` });
    },
    onError: () => toast.error('Generation failed'),
  });

  function copyCode() {
    if (!generated) return;
    navigator.clipboard?.writeText(generated);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function downloadCode() {
    if (!generated) return;
    const lang = LANGUAGES.find((l) => l.id === language)!;
    const blob = new Blob([generated], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aegis-sdk-${language}-${version}${lang.ext}`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FileCode2 className="size-4" />
            Generate SDK
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label className="text-xs">Language</Label>
              <Select value={language} onValueChange={(v) => setLanguage(v as typeof language)}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {LANGUAGES.map((l) => (
                    <SelectItem key={l.id} value={l.id}>{l.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs">Version</Label>
              <Input value={version} onChange={(e) => setVersion(e.target.value)} className="mt-1 font-mono" />
            </div>
          </div>
          <Button onClick={() => generate.mutate({ language, version })} disabled={generate.isPending}>
            {generate.isPending ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />}
            Generate SDK
          </Button>
        </CardContent>
      </Card>

      {generated && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-base">
              <span>Generated Code — aegis-sdk-{language}-{version}{LANGUAGES.find((l) => l.id === language)?.ext}</span>
              <div className="flex gap-1">
                <Button variant="ghost" size="sm" onClick={copyCode}>
                  {copied ? <Check className="size-4 text-green-500" /> : <Copy className="size-4" />}
                </Button>
                <Button variant="ghost" size="sm" onClick={downloadCode}>
                  Download
                </Button>
              </div>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ScrollArea className="h-[400px] w-full rounded-lg bg-zinc-950 p-4">
              <pre className="text-xs text-zinc-100 font-mono whitespace-pre-wrap">{generated}</pre>
            </ScrollArea>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Build History ({builds.data?.length ?? 0})</CardTitle>
        </CardHeader>
        <CardContent>
          {builds.data?.length > 0 ? (
            <div className="space-y-2">
              {builds.data.map((b: any) => (
                <div key={b.id} className="flex items-center justify-between p-2 rounded-lg bg-muted/50">
                  <div>
                    <div className="text-sm font-medium capitalize">{b.language} v{b.version}</div>
                    <div className="text-xs text-muted-foreground">
                      {b.sizeBytes ? `${(b.sizeBytes / 1024).toFixed(0)} KB` : '—'} · {new Date(b.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                  <Badge variant={b.buildStatus === 'ready' ? 'success' : b.buildStatus === 'building' ? 'warning' : 'destructive'}>
                    {b.buildStatus}
                  </Badge>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-sm text-muted-foreground py-4 text-center">No builds yet.</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
