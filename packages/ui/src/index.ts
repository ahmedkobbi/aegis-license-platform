/**
 * @aegis/ui — shared shadcn/ui component exports for admin + portal.
 *
 * Per master spec §5:
 *   "packages/ui/ — shared shadcn/ui component library (admin + portal)"
 *
 * This package re-exports the shadcn/ui components so both apps/admin
 * and apps/portal import from one place. It also exports the Aegis-specific
 * design tokens + the AegisMark + status badges.
 */

// Re-export all shadcn/ui primitives
export { Button, type ButtonProps, buttonVariants } from './button.js';
export { Badge, type BadgeProps, badgeVariants } from './badge.js';
export { Input, type InputProps } from './input.js';
export { Label, type LabelProps } from './label.js';
export { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from './card.js';
export { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger } from './dialog.js';
export { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from './sheet.js';
export { Tabs, TabsList, TabsTrigger, TabsContent } from './tabs.js';
export { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './select.js';
export { Switch } from './switch.js';
export { Checkbox } from './checkbox.js';
export { Textarea } from './textarea.js';
export { ScrollArea } from './scroll-area.js';
export { Avatar, AvatarFallback, AvatarImage } from './avatar.js';
export { Progress } from './progress.js';
export { Separator } from './separator.js';
export { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './tooltip.js';
export { Skeleton } from './skeleton.js';
export { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from './dropdown-menu.js';
export { Popover, PopoverContent, PopoverTrigger } from './popover.js';

// Aegis-specific components
export { AegisMark } from './aegis-mark.js';
export { LicenseStatusBadge, MachineLockBadge, TransactionStatusBadge, CommandStatusBadge, TicketStatusBadge, TicketPriorityBadge, StatusPill } from './status-badges.js';

// Design tokens
export const AEGIS_TOKENS = {
  colors: {
    canvas: '#F4F6FA',
    surface: '#FFFFFF',
    primary: '#0074E4',
    destructive: '#D93025',
    success: '#1E8E3E',
    warning: '#E37400',
    info: '#0074E4',
  },
  darkColors: {
    canvas: '#101318',
    surface: '#1A1E26',
    primary: '#2E96FF',
    destructive: '#FF5C4D',
    success: '#34D36B',
    warning: '#FFB155',
    info: '#2E96FF',
  },
  radius: { sm: 12, md: 16, lg: 20, xl: 24, '2xl': 28, pill: 9999 },
  fonts: {
    display: 'Manrope',
    body: 'Inter',
    mono: 'JetBrains Mono',
    arabic: 'Noto Sans Arabic',
    cjk: 'Noto Sans SC',
  },
} as const;
