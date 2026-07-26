/**
 * Auth email templates — helpers that build + send transactional emails
 * for authentication flows.
 *
 * Each function:
 *   1. Builds the HTML + text body from a template
 *   2. Calls `sendEmail` with the right params
 *   3. Returns the result (success/failure + provider)
 *
 * SECURITY:
 *   - Verification + reset tokens are NEVER in the email body as raw
 *     tokens — they're embedded in a URL that the user clicks.
 *   - The URLs use the APP_URL env var (never localhost in prod).
 *   - All emails are logged to the EmailLog table by `sendEmail`.
 *   - Recipient emails are validated before sending.
 *
 * TEMPLATES:
 *   - verify-email     — sent on signup + email change
 *   - password-reset   — sent on forgot-password + owner-initiated reset
 *   - password-changed — security alert after successful password change
 *   - email-changed    — notification sent to old + new email after owner change
 */

import { sendEmail } from './email';

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? process.env.APP_URL ?? 'http://localhost:3000';

/**
 * Send the email verification link.
 * Called by:
 *   - POST /api/v1/auth/signup (initial verification)
 *   - PATCH /api/v1/profile (when staff changes their own email)
 */
export async function sendVerificationEmail(
  email: string,
  token: string,
  locale: string = 'en',
): Promise<{ success: boolean; error?: string }> {
  const verifyUrl = `${APP_URL}/verify-email?token=${token}`;
  const subject =
    locale === 'fr' ? 'Vérifiez votre adresse e-mail — Aegis' :
    locale === 'ar' ? 'تأكيد عنوان البريد الإلكتروني — Aegis' :
    locale === 'ru' ? 'Подтвердите ваш email — Aegis' :
    locale === 'zh-Hans' ? '验证您的邮箱 — Aegis' :
    'Verify your email address — Aegis';

  const htmlBody = `
<!DOCTYPE html>
<html lang="${locale}">
<body style="font-family: -apple-system, system-ui, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #1a1a1a;">
  <div style="background: #0074E4; color: white; padding: 20px 24px; border-radius: 16px 16px 0 0; font-size: 20px; font-weight: 700;">Aegis</div>
  <div style="background: #f8f9fa; padding: 32px 24px; border-radius: 0 0 16px 16px; border: 1px solid #e0e0e0; border-top: none;">
    <h1 style="font-size: 22px; margin: 0 0 16px;">${subject}</h1>
    <p style="font-size: 15px; line-height: 1.6; color: #555; margin: 0 0 24px;">
      Please verify your email address to complete your account setup. This link expires in 1 hour.
    </p>
    <a href="${verifyUrl}" style="display: inline-block; background: #0074E4; color: white; padding: 14px 32px; border-radius: 999px; text-decoration: none; font-weight: 600; font-size: 15px;">
      Verify Email
    </a>
    <p style="font-size: 13px; color: #888; margin: 24px 0 0;">
      If you didn't create an account, you can safely ignore this email.
    </p>
    <p style="font-size: 12px; color: #aaa; margin: 16px 0 0; word-break: break-all;">
      Or copy this link: ${verifyUrl}
    </p>
  </div>
</body>
</html>`.trim();

  const textBody = `${subject}

Please verify your email address: ${verifyUrl}

This link expires in 1 hour. If you didn't create an account, you can safely ignore this email.`.trim();

  const result = await sendEmail({
    to: email,
    template: 'auth.verify_email',
    locale,
    subject,
    htmlBody,
    textBody,
    tags: { type: 'auth', flow: 'verify-email' },
  });
  return { success: result.success, error: result.error };
}

/**
 * Send the password reset link.
 * Called by:
 *   - POST /api/v1/auth/forgot-password (self-service)
 *   - POST /api/v1/admin/customers/[id]/password-reset (owner-initiated)
 */
export async function sendPasswordResetEmail(
  email: string,
  token: string,
  locale: string = 'en',
  initiatedByOwner: boolean = false,
): Promise<{ success: boolean; error?: string }> {
  const resetUrl = `${APP_URL}/reset-password?token=${token}`;
  const subject =
    locale === 'fr' ? 'Réinitialisation de votre mot de passe — Aegis' :
    locale === 'ar' ? 'إعادة تعيين كلمة المرور — Aegis' :
    locale === 'ru' ? 'Сброс пароля — Aegis' :
    locale === 'zh-Hans' ? '重置您的密码 — Aegis' :
    'Reset your password — Aegis';

  const intro = initiatedByOwner
    ? 'An account administrator has initiated a password reset for your account. If this was expected, click the link below to set a new password.'
    : 'We received a request to reset your password. Click the link below to set a new password.';

  const htmlBody = `
<!DOCTYPE html>
<html lang="${locale}">
<body style="font-family: -apple-system, system-ui, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #1a1a1a;">
  <div style="background: #0074E4; color: white; padding: 20px 24px; border-radius: 16px 16px 0 0; font-size: 20px; font-weight: 700;">Aegis</div>
  <div style="background: #f8f9fa; padding: 32px 24px; border-radius: 0 0 16px 16px; border: 1px solid #e0e0e0; border-top: none;">
    <h1 style="font-size: 22px; margin: 0 0 16px;">${subject}</h1>
    <p style="font-size: 15px; line-height: 1.6; color: #555; margin: 0 0 24px;">
      ${intro}
    </p>
    <a href="${resetUrl}" style="display: inline-block; background: #0074E4; color: white; padding: 14px 32px; border-radius: 999px; text-decoration: none; font-weight: 600; font-size: 15px;">
      Reset Password
    </a>
    <p style="font-size: 13px; color: #888; margin: 24px 0 0;">
      This link expires in 1 hour. If you didn't request a password reset, you can safely ignore this email.
    </p>
    <p style="font-size: 12px; color: #aaa; margin: 16px 0 0; word-break: break-all;">
      Or copy this link: ${resetUrl}
    </p>
  </div>
</body>
</html>`.trim();

  const textBody = `${subject}

${intro}

Reset link: ${resetUrl}

This link expires in 1 hour. If you didn't request a password reset, you can safely ignore this email.`.trim();

  const result = await sendEmail({
    to: email,
    template: 'auth.password_reset',
    locale,
    subject,
    htmlBody,
    textBody,
    tags: { type: 'auth', flow: 'password-reset', initiatedByOwner: String(initiatedByOwner) },
  });
  return { success: result.success, error: result.error };
}

/**
 * Send a security alert after a successful password change.
 * Called by:
 *   - POST /api/v1/profile/password
 */
export async function sendPasswordChangedAlert(
  email: string,
  locale: string = 'en',
): Promise<{ success: boolean; error?: string }> {
  const subject =
    locale === 'fr' ? 'Votre mot de passe a été modifié — Aegis' :
    'Your password was changed — Aegis';

  const htmlBody = `
<!DOCTYPE html>
<html><body style="font-family: -apple-system, system-ui, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px;">
  <div style="background: #0074E4; color: white; padding: 20px 24px; border-radius: 16px 16px 0 0; font-size: 20px; font-weight: 700;">Aegis</div>
  <div style="background: #f8f9fa; padding: 32px 24px; border-radius: 0 0 16px 16px; border: 1px solid #e0e0e0; border-top: none;">
    <h1 style="font-size: 22px; margin: 0 0 16px;">${subject}</h1>
    <p style="font-size: 15px; line-height: 1.6; color: #555; margin: 0 0 16px;">
      Your account password was changed successfully. All other active sessions have been revoked.
    </p>
    <p style="font-size: 15px; line-height: 1.6; color: #555; margin: 0 0 16px;">
      <strong>If you did not make this change,</strong> please contact support immediately — your account may be compromised.
    </p>
    <p style="font-size: 13px; color: #888; margin: 16px 0 0;">
      Time: ${new Date().toISOString()}
    </p>
  </div>
</body></html>`.trim();

  const textBody = `${subject}

Your account password was changed successfully. All other active sessions have been revoked.

If you did not make this change, please contact support immediately.

Time: ${new Date().toISOString()}`.trim();

  const result = await sendEmail({
    to: email,
    template: 'auth.password_changed',
    locale,
    subject,
    htmlBody,
    textBody,
    tags: { type: 'auth', flow: 'password-changed-alert' },
  });
  return { success: result.success, error: result.error };
}

/**
 * Send notification to both old + new email after an owner changes a
 * customer's email. This is critical for security — the old email owner
 * gets a "your email is being changed" notice, and the new email owner
 * gets a "you now have an account" notice.
 */
export async function sendEmailChangeNotifications(
  oldEmail: string,
  newEmail: string,
  customerName: string | null,
  locale: string = 'en',
): Promise<{ oldEmailResult: { success: boolean; error?: string }; newEmailResult: { success: boolean; error?: string } }> {
  const subject = 'Your account email was changed — Aegis';

  const oldHtml = `
<!DOCTYPE html>
<html><body style="font-family: -apple-system, system-ui, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px;">
  <div style="background: #0074E4; color: white; padding: 20px 24px; border-radius: 16px 16px 0 0; font-size: 20px; font-weight: 700;">Aegis</div>
  <div style="background: #f8f9fa; padding: 32px 24px; border-radius: 0 0 16px 16px; border: 1px solid #e0e0e0; border-top: none;">
    <h1 style="font-size: 22px; margin: 0 0 16px;">${subject}</h1>
    <p style="font-size: 15px; line-height: 1.6; color: #555; margin: 0 0 16px;">
      The email address associated with the account${customerName ? ` for <strong>${customerName}</strong>` : ''} has been changed from <strong>${oldEmail}</strong> to <strong>${newEmail}</strong>.
    </p>
    <p style="font-size: 15px; line-height: 1.6; color: #555; margin: 0 0 16px;">
      The new email address must be verified before it can be used for login.
    </p>
    <p style="font-size: 13px; color: #888; margin: 16px 0 0;">
      If you did not request this change, please contact support immediately.
    </p>
  </div>
</body></html>`.trim();

  const oldResult = await sendEmail({
    to: oldEmail,
    template: 'auth.email_changed_old',
    locale,
    subject,
    htmlBody: oldHtml,
    textBody: `${subject}\n\nThe email for the account${customerName ? ` for ${customerName}` : ''} was changed from ${oldEmail} to ${newEmail}.\n\nIf you did not request this change, please contact support immediately.`,
    tags: { type: 'auth', flow: 'email-changed-old' },
  });

  const newHtml = `
<!DOCTYPE html>
<html><body style="font-family: -apple-system, system-ui, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px;">
  <div style="background: #0074E4; color: white; padding: 20px 24px; border-radius: 16px 16px 0 0; font-size: 20px; font-weight: 700;">Aegis</div>
  <div style="background: #f8f9fa; padding: 32px 24px; border-radius: 0 0 16px 16px; border: 1px solid #e0e0e0; border-top: none;">
    <h1 style="font-size: 22px; margin: 0 0 16px;">Your email was added to an Aegis account</h1>
    <p style="font-size: 15px; line-height: 1.6; color: #555; margin: 0 0 16px;">
      An account administrator has set <strong>${newEmail}</strong> as the email address for the account${customerName ? ` of <strong>${customerName}</strong>` : ''}.
    </p>
    <p style="font-size: 15px; line-height: 1.6; color: #555; margin: 0 0 16px;">
      You will need to verify this email address before you can use it to log in.
    </p>
    <p style="font-size: 13px; color: #888; margin: 16px 0 0;">
      If you believe this was done in error, please contact the account administrator.
    </p>
  </div>
</body></html>`.trim();

  const newResult = await sendEmail({
    to: newEmail,
    template: 'auth.email_changed_new',
    locale,
    subject: 'Your email was added to an Aegis account',
    htmlBody: newHtml,
    textBody: `Your email was added to an Aegis account.\n\nAn account administrator has set ${newEmail} as the email for the account${customerName ? ` of ${customerName}` : ''}. You will need to verify this email before logging in.`,
    tags: { type: 'auth', flow: 'email-changed-new' },
  });

  return {
    oldEmailResult: { success: oldResult.success, error: oldResult.error },
    newEmailResult: { success: newResult.success, error: newResult.error },
  };
}
