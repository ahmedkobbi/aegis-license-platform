import { EmailLayout } from '../layouts/email-layout.js';
import { Heading, Text, Button, Section } from '@react-email/components';

/**
 * License issued — per master spec §8.8:
 *   "Transactional email: license issued"
 *
 * Sent when a new license is created and signed.
 * Locale-aware via the `locale` prop.
 */

export interface LicenseIssuedEmailProps {
  customerName: string;
  licenseKey: string;
  productName: string;
  expiresAt?: string;
  locale?: string;
  appName?: string;
}

const SUBJECTS: Record<string, string> = {
  en: 'Your license is ready',
  fr: 'Votre licence est prête',
  ar: 'ترخيصك جاهز',
  ru: 'Ваша лицензия готова',
  'zh-Hans': '您的许可证已就绪',
};

const BODIES: Record<string, { greeting: string; body: string; cta: string }> = {
  en: { greeting: 'Hi', body: `Your license for`, cta: 'Open the app' },
  fr: { greeting: 'Bonjour', body: 'Votre licence pour', cta: 'Ouvrir l\'application' },
  ar: 'unused', // handled separately
  ru: { greeting: 'Здравствуйте', body: 'Ваша лицензия для', cta: 'Открыть приложение' },
  'zh-Hans': { greeting: '您好', body: '您的许可证', cta: '打开应用' },
};

export function LicenseIssuedEmail({ customerName, licenseKey, productName, expiresAt, locale = 'en', appName = 'Aegis' }: LicenseIssuedEmailProps) {
  const tr = BODIES[locale] ?? BODIES.en;
  const subject = SUBJECTS[locale] ?? SUBJECTS.en;

  return (
    <EmailLayout preview={subject} locale={locale} appName={appName}>
      <Heading style={{ margin: '0 0 16px', fontSize: 22, fontWeight: 700 }}>
        {locale === 'ar' ? `مرحباً ${customerName}،` : `${tr.greeting} ${customerName},`}
      </Heading>
      <Text style={{ margin: '0 0 16px', lineHeight: 1.6, color: '#6B7280' }}>
        {locale === 'ar'
          ? `تم إصدار ترخيصك لـ ${productName} وهو جاهز للاستخدام.`
          : `${tr.body} ${productName} has been issued and is ready to use.`}
      </Text>
      <div className="callout">
        <div className="label">License key</div>
        <div className="value" style={{ fontFamily: 'monospace', fontSize: 14 }}>{licenseKey}</div>
      </div>
      {expiresAt && (
        <Text style={{ fontSize: 12, color: '#6B7280', margin: '8px 0 16px' }}>
          {locale === 'ar' ? `تنتهي في: ${expiresAt}` : `Expires: ${expiresAt}`}
        </Text>
      )}
      <Section style={{ textAlign: 'center', margin: '16px 0' }}>
        <Button className="btn" href="#">
          {locale === 'ar' ? 'افتح التطبيق' : tr.cta}
        </Button>
      </Section>
    </EmailLayout>
  );
}

export const licenseIssuedSubject = (locale: string = 'en') => SUBJECTS[locale] ?? SUBJECTS.en;
