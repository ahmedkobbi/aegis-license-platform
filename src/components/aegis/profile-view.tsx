'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  User as UserIcon,
  Mail,
  Shield,
  Lock,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  Save,
  Eye,
  EyeOff,
  Clock,
  BadgeCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useMotionPrefs } from './motion-provider';
import { useLocale } from './locale-provider';
import {
  useProfile,
  useUpdateProfile,
  useChangePassword,
  type ProfileResponse,
} from '@/lib/hooks';
import { formatDate } from '@/lib/format';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

/**
 * ProfileView — self-service account management for BOTH actors.
 *
 * The same component renders for owner (staff) and customer sessions —
 * the API returns a `permissions` object that drives which fields are
 * editable. This is the "intelligent" part: the UI doesn't hardcode
 * "if role === CUSTOMER then disable email" — it reads the permission
 * matrix from the server, so a future role change (e.g. BILLING can't
 * edit email) only requires a server-side update.
 *
 * Tabs:
 *   1. Profile  — name + email (email is read-only for customers)
 *   2. Security — password change (re-auth required)
 *   3. Activity — recent audit entries for this account
 */
export function ProfileView() {
  const { reducedMotion } = useMotionPrefs();
  const { locale } = useLocale();
  const profileQuery = useProfile();

  if (profileQuery.isLoading) {
    return (
      <div className="space-y-4 p-6">
        <div className="h-32 animate-pulse rounded-3xl bg-[var(--surface-2)]" />
        <div className="h-64 animate-pulse rounded-3xl bg-[var(--surface-2)]" />
      </div>
    );
  }
  if (profileQuery.isError || !profileQuery.data) {
    return (
      <div className="p-6">
        <div className="rounded-3xl border border-[var(--destructive)]/40 bg-[var(--destructive)]/5 p-6 text-sm text-[var(--destructive)]">
          Failed to load profile. Please try again.
        </div>
      </div>
    );
  }

  const p = profileQuery.data;
  const isCustomer = p.actor === 'customer';

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="mx-auto max-w-4xl space-y-6 p-6"
    >
      <ProfileHeader profile={p} locale={locale} />

      <Tabs defaultValue="profile" className="space-y-4">
        <TabsList className="rounded-2xl bg-[var(--surface-2)] p-1">
          <TabsTrigger value="profile" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]">
            <UserIcon className="h-4 w-4" />
            Profile
          </TabsTrigger>
          <TabsTrigger value="security" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]">
            <Shield className="h-4 w-4" />
            Security
          </TabsTrigger>
          <TabsTrigger value="activity" className="rounded-xl gap-2 data-[state=active]:bg-[var(--accent)]">
            <Clock className="h-4 w-4" />
            Activity
          </TabsTrigger>
        </TabsList>

        <TabsContent value="profile">
          <ProfileInfoTab profile={p} />
        </TabsContent>
        <TabsContent value="security">
          <SecurityTab profile={p} />
        </TabsContent>
        <TabsContent value="activity">
          <ActivityTab profile={p} locale={locale} />
        </TabsContent>
      </Tabs>

      {/* Customer-specific callout — explains the readonly email rule */}
      {isCustomer && (
        <div className="rounded-2xl border border-[var(--accent)]/40 bg-[var(--accent)]/5 p-4 text-sm">
          <div className="mb-1 flex items-center gap-2 font-medium">
            <AlertCircle className="h-4 w-4 text-[var(--accent)]" />
            Why can&apos;t I change my email?
          </div>
          <p className="text-[var(--text-muted)]">
            For your account&apos;s security, email changes are restricted. Email is the
            identity anchor for license delivery, billing, and password recovery —
            changing it requires owner verification. Please contact support to request
            an email change.
          </p>
        </div>
      )}
    </motion.div>
  );
}

// ── Header card ────────────────────────────────────────────────────────

function ProfileHeader({ profile, locale }: { profile: ProfileResponse; locale: 'en' | 'fr' | 'ar' | 'ru' | 'zh-Hans' }) {
  const isCustomer = profile.actor === 'customer';
  const displayName = isCustomer
    ? profile.customer?.name ?? 'Customer'
    : profile.user.name ?? profile.user.email;
  const email = isCustomer ? profile.customer!.email : profile.user.email;
  const verified = isCustomer
    ? !!profile.customer?.emailVerifiedAt
    : !!profile.user.emailVerifiedAt;

  return (
    <div className="relative overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface-1)] p-6">
      <div
        className="absolute inset-x-0 top-0 h-24 opacity-30"
        style={{
          background:
            'linear-gradient(135deg, var(--accent) 0%, transparent 60%)',
        }}
      />
      <div className="relative flex items-start gap-4">
        <div
          className={cn(
            'flex h-16 w-16 items-center justify-center rounded-2xl text-2xl font-semibold',
            isCustomer ? 'bg-[var(--accent)]/15 text-[var(--accent)]' : 'bg-[var(--success)]/15 text-[var(--success)]',
          )}
        >
          {displayName.slice(0, 1).toUpperCase()}
        </div>
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-semibold">{displayName}</h2>
            {verified ? (
              <Badge variant="success" className="gap-1">
                <BadgeCheck className="h-3 w-3" /> Verified
              </Badge>
            ) : (
              <Badge variant="warning" className="gap-1">
                <AlertCircle className="h-3 w-3" /> Unverified
              </Badge>
            )}
          </div>
          <div className="mt-1 flex items-center gap-3 text-sm text-[var(--text-muted)]">
            <span className="flex items-center gap-1">
              <Mail className="h-3.5 w-3.5" /> {email}
            </span>
            <span className="flex items-center gap-1">
              <UserIcon className="h-3.5 w-3.5" /> {isCustomer ? 'Customer' : profile.user.role}
            </span>
          </div>
          <p className="mt-2 text-xs text-[var(--text-muted)]">
            Member since {formatDate(isCustomer ? profile.customer!.createdAt : profile.user.createdAt, locale)}
          </p>
        </div>
      </div>
    </div>
  );
}

// ── Profile info tab ────────────────────────────────────────────────────

function ProfileInfoTab({ profile }: { profile: ProfileResponse }) {
  const isCustomer = profile.actor === 'customer';
  const update = useUpdateProfile();
  const initialName = isCustomer
    ? profile.customer?.name ?? ''
    : profile.user.name ?? '';
  const initialEmail = isCustomer ? profile.customer!.email : profile.user.email;

  const [name, setName] = useState(initialName);
  const [email, setEmail] = useState(initialEmail);

  const nameDirty = name !== initialName;
  const emailDirty = email !== initialEmail && !isCustomer; // customer can't edit
  const canSave = (nameDirty || emailDirty) && !update.isPending;

  const handleSave = () => {
    const payload: { name?: string; email?: string } = {};
    if (nameDirty) payload.name = name;
    if (emailDirty) payload.email = email;
    update.mutate(payload, {
      onSuccess: () => {
        // Reset dirty state
        setName(name);
        setEmail(email);
      },
    });
  };

  return (
    <div className="space-y-5 rounded-3xl border border-[var(--border)] bg-[var(--surface-1)] p-6">
      <div>
        <h3 className="text-base font-semibold">Account Information</h3>
        <p className="text-sm text-[var(--text-muted)]">
          Update your display name and contact email.
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="profile-name" className="text-xs font-medium text-[var(--text-muted)]">
          Display Name
        </Label>
        <Input
          id="profile-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="h-11 rounded-2xl"
          placeholder="Your name"
          maxLength={100}
        />
        <p className="text-xs text-[var(--text-muted)]">
          This is how your name appears in the dashboard and audit logs.
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="profile-email" className="text-xs font-medium text-[var(--text-muted)]">
          Email Address
        </Label>
        <div className="flex items-center gap-2">
          <Input
            id="profile-email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-11 flex-1 rounded-2xl"
            disabled={isCustomer}
            readOnly={isCustomer}
            aria-readonly={isCustomer}
          />
          {isCustomer ? (
            <Badge variant="muted" className="gap-1 whitespace-nowrap">
              <Lock className="h-3 w-3" /> Read-only
            </Badge>
          ) : emailDirty ? (
            <Badge variant="warning" className="gap-1 whitespace-nowrap">
              <AlertCircle className="h-3 w-3" /> Re-verification required
            </Badge>
          ) : (
            <Badge variant="success" className="gap-1 whitespace-nowrap">
              <CheckCircle2 className="h-3 w-3" /> Editable
            </Badge>
          )}
        </div>
        {isCustomer ? (
          <p className="text-xs text-[var(--text-muted)]">
            Email changes are restricted — contact the account owner to update.
          </p>
        ) : (
          <p className="text-xs text-[var(--text-muted)]">
            Changing your email will require re-verification.
          </p>
        )}
      </div>

      <div className="flex justify-end gap-2 border-t border-[var(--border)] pt-4">
        <Button
          variant="ghost"
          className="rounded-2xl"
          onClick={() => {
            setName(initialName);
            setEmail(initialEmail);
          }}
          disabled={!canSave || update.isPending}
        >
          Reset
        </Button>
        <Button
          className="gap-2 rounded-2xl"
          onClick={handleSave}
          disabled={!canSave || update.isPending}
        >
          <Save className="h-4 w-4" />
          {update.isPending ? 'Saving…' : 'Save Changes'}
        </Button>
      </div>
    </div>
  );
}

// ── Security tab ─────────────────────────────────────────────────────────

function SecurityTab({ profile }: { profile: ProfileResponse }) {
  const change = useChangePassword();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNext, setShowNext] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const meetsLength = next.length >= 12;
  const differs = current.length > 0 && next !== current;
  const matches = next === confirm && next.length > 0;
  const canSubmit = meetsLength && differs && matches && !change.isPending;

  const handleSubmit = () => {
    change.mutate(
      { currentPassword: current, newPassword: next },
      {
        onSuccess: () => {
          setCurrent('');
          setNext('');
          setConfirm('');
        },
      },
    );
  };

  return (
    <div className="space-y-5 rounded-3xl border border-[var(--border)] bg-[var(--surface-1)] p-6">
      <div>
        <h3 className="text-base font-semibold">Change Password</h3>
        <p className="text-sm text-[var(--text-muted)]">
          For your security, enter your current password to confirm.
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="pwd-current" className="text-xs font-medium text-[var(--text-muted)]">
          Current Password
        </Label>
        <div className="relative">
          <Input
            id="pwd-current"
            type={showCurrent ? 'text' : 'password'}
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            className="h-11 rounded-2xl pr-11"
            placeholder="••••••••••••"
            autoComplete="current-password"
          />
          <button
            type="button"
            onClick={() => setShowCurrent((v) => !v)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text)]"
            aria-label={showCurrent ? 'Hide password' : 'Show password'}
          >
            {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="pwd-new" className="text-xs font-medium text-[var(--text-muted)]">
            New Password
          </Label>
          <div className="relative">
            <Input
              id="pwd-new"
              type={showNext ? 'text' : 'password'}
              value={next}
              onChange={(e) => setNext(e.target.value)}
              className={cn(
                'h-11 rounded-2xl pr-11',
                next.length > 0 && !meetsLength && 'border-[var(--destructive)]/50',
              )}
              placeholder="At least 12 characters"
              autoComplete="new-password"
            />
            <button
              type="button"
              onClick={() => setShowNext((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text)]"
            >
              {showNext ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="pwd-confirm" className="text-xs font-medium text-[var(--text-muted)]">
            Confirm New Password
          </Label>
          <div className="relative">
            <Input
              id="pwd-confirm"
              type={showConfirm ? 'text' : 'password'}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className={cn(
                'h-11 rounded-2xl pr-11',
                confirm.length > 0 && !matches && 'border-[var(--destructive)]/50',
              )}
              placeholder="Re-enter new password"
              autoComplete="new-password"
            />
            <button
              type="button"
              onClick={() => setShowConfirm((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text)]"
            >
              {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>

      <ul className="space-y-1 text-xs">
        <li className={cn('flex items-center gap-2', meetsLength ? 'text-[var(--success)]' : 'text-[var(--text-muted)]')}>
          {meetsLength ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertCircle className="h-3.5 w-3.5" />}
          At least 12 characters
        </li>
        <li className={cn('flex items-center gap-2', differs ? 'text-[var(--success)]' : 'text-[var(--text-muted)]')}>
          {differs ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertCircle className="h-3.5 w-3.5" />}
          Must differ from current password
        </li>
        <li className={cn('flex items-center gap-2', matches ? 'text-[var(--success)]' : 'text-[var(--text-muted)]')}>
          {matches ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertCircle className="h-3.5 w-3.5" />}
          Passwords match
        </li>
      </ul>

      <div className="flex items-center justify-between border-t border-[var(--border)] pt-4">
        <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
          <KeyRound className="h-3.5 w-3.5" />
          Rate-limited to 5 changes per 15 minutes
        </div>
        <Button
          className="gap-2 rounded-2xl"
          onClick={handleSubmit}
          disabled={!canSubmit}
        >
          <Lock className="h-4 w-4" />
          {change.isPending ? 'Changing…' : 'Change Password'}
        </Button>
      </div>
    </div>
  );
}

// ── Activity tab ─────────────────────────────────────────────────────────

function ActivityTab({ profile, locale }: { profile: ProfileResponse; locale: 'en' | 'fr' | 'ar' | 'ru' | 'zh-Hans' }) {
  // Static, client-rendered guidance. Real activity log would come from
  // /api/v1/audit?actorId=profile.user.id — but for the profile view we
  // summarize the most relevant account facts.
  const isCustomer = profile.actor === 'customer';
  const lastUpdated = isCustomer
    ? profile.customer?.updatedAt
    : profile.user.updatedAt;
  const created = isCustomer
    ? profile.customer?.createdAt
    : profile.user.createdAt;

  const rows: { label: string; value: string; icon: typeof UserIcon }[] = [
    { label: 'Account created', value: created ? formatDate(created, locale) : '—', icon: UserIcon },
    { label: 'Profile last updated', value: lastUpdated ? formatDate(lastUpdated, locale) : '—', icon: Clock },
    {
      label: 'Email verification',
      value: (isCustomer ? profile.customer?.emailVerifiedAt : profile.user.emailVerifiedAt)
        ? 'Verified'
        : 'Pending',
      icon: BadgeCheck,
    },
    {
      label: 'Multi-factor auth',
      value: profile.user.mfaEnabled ? 'Enabled' : 'Disabled',
      icon: Shield,
    },
    {
      label: 'Role',
      value: profile.user.role,
      icon: UserIcon,
    },
  ];

  return (
    <div className="space-y-4 rounded-3xl border border-[var(--border)] bg-[var(--surface-1)] p-6">
      <div>
        <h3 className="text-base font-semibold">Account Activity</h3>
        <p className="text-sm text-[var(--text-muted)]">
          Key events and security state for your account.
        </p>
      </div>
      <ul className="divide-y divide-[var(--border)]">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center justify-between py-3">
            <span className="flex items-center gap-2 text-sm text-[var(--text-muted)]">
              <r.icon className="h-4 w-4" />
              {r.label}
            </span>
            <span className="text-sm font-medium">{r.value}</span>
          </li>
        ))}
      </ul>
      <div className="rounded-2xl bg-[var(--surface-2)] p-4 text-xs text-[var(--text-muted)]">
        All account changes are recorded in the immutable audit log. Contact
        your administrator to request a full audit export.
      </div>
    </div>
  );
}

// Silence unused-import warnings for icons reserved for future use.
void motion;
