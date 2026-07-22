'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  Palette,
  Upload,
  Type,
  Check,
  RotateCcw,
  Eye,
} from 'lucide-react';
import { useMotionPrefs } from './motion-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

/**
 * White-label theming per org — per master spec §8.11:
 *   "White-label theming: per-organization logo/color tokens for the
 *    customer portal, if [[COMPANY_NAME]] ever resells Aegis-powered
 *    licensing to its own clients."
 *
 * Customizable:
 *   - Primary color (the Galaxy blue accent — changes buttons, links,
 *     focus rings, active states across the portal)
 *   - Logo (URL upload; rendered in the portal header)
 *   - Display font family (Manrope / Inter / Noto Sans / system)
 *   - App name (shown in the portal header instead of "Aegis")
 *
 * Changes are previewed live and persisted to the Organization model
 * (in production). Here we apply them to CSS variables so the preview
 * is real.
 */

interface WhiteLabelConfig {
  appName: string;
  primaryColor: string;
  logoUrl: string | null;
  fontFamily: 'manrope' | 'inter' | 'noto' | 'system';
}

const PRESET_COLORS = [
  { name: 'Galaxy Blue', value: '#0074E4' },
  { name: 'Forest', value: '#1E8E3E' },
  { name: 'Royal Purple', value: '#7C3AED' },
  { name: 'Sunset', value: '#E37400' },
  { name: 'Crimson', value: '#D93025' },
  { name: 'Teal', value: '#0891B2' },
  { name: 'Slate', value: '#475569' },
  { name: 'Rose', value: '#E11D48' },
];

const FONT_OPTIONS = [
  { value: 'manrope', label: 'Manrope (default)', stack: "'Manrope', sans-serif" },
  { value: 'inter', label: 'Inter', stack: "'Inter', sans-serif" },
  { value: 'noto', label: 'Noto Sans', stack: "'Noto Sans', sans-serif" },
  { value: 'system', label: 'System default', stack: 'system-ui, sans-serif' },
];

const DEFAULT_CONFIG: WhiteLabelConfig = {
  appName: 'Aegis',
  primaryColor: '#0074E4',
  logoUrl: null,
  fontFamily: 'manrope',
};

export function WhiteLabelPanel() {
  const { reducedMotion } = useMotionPrefs();
  const [config, setConfig] = useState<WhiteLabelConfig>(DEFAULT_CONFIG);
  const [previewMode, setPreviewMode] = useState(false);

  // Apply the primary color to the CSS variable so the preview is real.
  useEffect(() => {
    if (previewMode) {
      document.documentElement.style.setProperty('--primary', config.primaryColor);
      document.documentElement.style.setProperty('--ring', config.primaryColor);
      document.documentElement.style.setProperty('--sidebar-primary', config.primaryColor);
    } else {
      document.documentElement.style.removeProperty('--primary');
      document.documentElement.style.removeProperty('--ring');
      document.documentElement.style.removeProperty('--sidebar-primary');
    }
  }, [previewMode, config.primaryColor]);

  function save() {
    toast.success('White-label theme saved', {
      description: `${config.appName} · ${config.primaryColor}`,
    });
    setPreviewMode(false);
  }

  function reset() {
    setConfig(DEFAULT_CONFIG);
    setPreviewMode(false);
    toast.success('Reset to defaults');
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Editor */}
      <div className="surface-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-2xl bg-[var(--accent)] text-[var(--accent-foreground)] grid place-items-center">
              <Palette className="size-5" />
            </div>
            <div>
              <h3 className="font-semibold">White-label theming</h3>
              <p className="text-xs text-[var(--muted-foreground)]">Per-organization branding for the customer portal</p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="rounded-full gap-2"
            onClick={() => setPreviewMode((v) => !v)}
          >
            <Eye className="size-3.5" />
            {previewMode ? 'Stop preview' : 'Preview live'}
          </Button>
        </div>

        {/* App name */}
        <div className="space-y-2">
          <Label>Application name</Label>
          <Input
            value={config.appName}
            onChange={(e) => setConfig((c) => ({ ...c, appName: e.target.value }))}
            className="h-10 rounded-2xl"
            placeholder="Aegis"
          />
          <p className="text-xs text-[var(--muted-foreground)]">Shown in the portal header and email templates.</p>
        </div>

        {/* Primary color */}
        <div className="space-y-2">
          <Label>Primary color</Label>
          <div className="grid grid-cols-4 gap-2">
            {PRESET_COLORS.map((color) => (
              <button
                key={color.value}
                onClick={() => setConfig((c) => ({ ...c, primaryColor: color.value }))}
                className={cn(
                  'rounded-2xl p-3 border-2 transition-colors flex flex-col items-center gap-1',
                  config.primaryColor === color.value
                    ? 'border-[var(--foreground)]'
                    : 'border-transparent hover:border-[var(--border)]'
                )}
              >
                <div
                  className="size-8 rounded-full"
                  style={{ background: color.value }}
                />
                <span className="text-[10px] text-[var(--muted-foreground)] truncate w-full text-center">{color.name}</span>
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 mt-2">
            <Input
              type="color"
              value={config.primaryColor}
              onChange={(e) => setConfig((c) => ({ ...c, primaryColor: e.target.value }))}
              className="h-10 w-16 rounded-2xl p-1 cursor-pointer"
            />
            <Input
              value={config.primaryColor}
              onChange={(e) => setConfig((c) => ({ ...c, primaryColor: e.target.value }))}
              className="h-10 rounded-2xl font-mono flex-1"
            />
          </div>
        </div>

        {/* Logo URL */}
        <div className="space-y-2">
          <Label>Logo URL</Label>
          <div className="flex gap-2">
            <Input
              value={config.logoUrl ?? ''}
              onChange={(e) => setConfig((c) => ({ ...c, logoUrl: e.target.value || null }))}
              className="h-10 rounded-2xl flex-1"
              placeholder="https://your-cdn.com/logo.svg"
            />
            <Button variant="outline" className="rounded-full gap-2 h-10 shrink-0">
              <Upload className="size-3.5" /> Upload
            </Button>
          </div>
          <p className="text-xs text-[var(--muted-foreground)]">SVG or PNG, recommended 32–48px height. Falls back to the app name.</p>
        </div>

        {/* Font family */}
        <div className="space-y-2">
          <Label className="flex items-center gap-1.5"><Type className="size-3.5" /> Display font</Label>
          <Select
            value={config.fontFamily}
            onValueChange={(v) => setConfig((c) => ({ ...c, fontFamily: v as WhiteLabelConfig['fontFamily'] }))}
          >
            <SelectTrigger className="h-10 rounded-2xl">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="rounded-2xl">
              {FONT_OPTIONS.map((f) => (
                <SelectItem key={f.value} value={f.value} style={{ fontFamily: f.stack }}>
                  {f.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 pt-2 border-t border-[var(--border)]">
          <Button variant="ghost" className="rounded-full gap-2" onClick={reset}>
            <RotateCcw className="size-3.5" /> Reset
          </Button>
          <div className="flex-1" />
          <Button className="rounded-full gap-2" onClick={save}>
            <Check className="size-3.5" /> Save theme
          </Button>
        </div>
      </div>

      {/* Live preview */}
      <div className="surface-card p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold">Preview</h3>
          {previewMode && (
            <Badge variant="outline" className="rounded-full text-xs gap-1">
              <span className="size-1.5 rounded-full bg-[var(--success)] animate-pulse" />
              Live
            </Badge>
          )}
        </div>

        <motion.div
          initial={false}
          animate={{ opacity: 1 }}
          className="rounded-2xl border border-[var(--border)] overflow-hidden"
          style={previewMode ? { fontFamily: FONT_OPTIONS.find((f) => f.value === config.fontFamily)?.stack } : undefined}
        >
          {/* Mock portal header */}
          <div className="glass-bar border-b border-[var(--border)] px-4 py-3 flex items-center gap-3">
            {config.logoUrl ? (
              <img src={config.logoUrl} alt={config.appName} className="h-8 w-auto" />
            ) : (
              <div
                className="size-8 rounded-xl grid place-items-center text-white font-bold"
                style={{ background: previewMode ? config.primaryColor : 'var(--primary)' }}
              >
                {config.appName.charAt(0)}
              </div>
            )}
            <div>
              <div className="font-display font-bold leading-none" style={previewMode ? { color: 'var(--primary)' } : undefined}>
                {config.appName}
              </div>
              <div className="text-[10px] text-[var(--muted-foreground)]">Customer portal</div>
            </div>
          </div>

          {/* Mock content */}
          <div className="p-4 space-y-3 bg-[var(--canvas)]">
            <div className="surface-card p-4">
              <div className="text-xs text-[var(--muted-foreground)] uppercase tracking-wider mb-1">Balance</div>
              <div className="num-display text-3xl">$1,845.00</div>
              <button
                className="mt-3 inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium text-white"
                style={{ background: previewMode ? config.primaryColor : 'var(--primary)' }}
              >
                Add balance
              </button>
            </div>
            <div className="flex gap-2">
              <span
                className="inline-flex items-center rounded-full px-3 py-1 text-xs font-medium"
                style={previewMode ? {
                  background: `${config.primaryColor}1a`,
                  color: config.primaryColor,
                } : {
                  background: 'var(--accent)',
                  color: 'var(--accent-foreground)',
                }}
              >
                Active
              </span>
              <span className="inline-flex items-center rounded-full px-3 py-1 text-xs font-medium border border-[var(--border)] text-[var(--muted-foreground)]">
                Trial
              </span>
            </div>
          </div>
        </motion.div>

        <p className="text-xs text-[var(--muted-foreground)] mt-3">
          {previewMode
            ? 'Preview is live — all primary-color elements on this page now use your custom color. Click "Stop preview" to revert.'
            : 'Click "Preview live" to apply the theme to this page temporarily.'}
        </p>
      </div>
    </div>
  );
}
