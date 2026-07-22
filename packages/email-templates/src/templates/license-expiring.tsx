import { EmailLayout } from '../layouts/email-layout.js';
import { Heading, Text, Button, Section } from '@react-email/components';

/** License expiring soon — per §8.8: "expiring in N days" */
export interface LicenseExpiringEmailProps {
  customerName: string;
  productName: string;
  expiresAt: string;
  daysLeft: number;
  locale?: string;
}

export function LicenseExpiringEmail({ customerName, productName, expiresAt, daysLeft, locale = 'en' }: LicenseExpiringEmailProps) {
  const tr = locale === 'fr' ? { greeting: 'Bonjour', renew: 'Renouveler' }
    : locale === 'ar' ? { greeting: 'مرحباً', renew: 'تجديد' }
    : locale === 'ru' ? { greeting: 'Здравствуйте', renew: 'Продлить' }
    : locale === 'zh-Hans' ? { greeting: '您好', renew: '续订' }
    : { greeting: 'Hi', renew: 'Renew license' };

  return (
    <EmailLayout preview={`Your license expires in ${daysLeft} days`} locale={locale}>
      <Heading style={{ margin: '0 0 16px', fontSize: 22, fontWeight: 700 }}>
        {tr.greeting} {customerName},
      </Heading>
      <Text style={{ margin: '0 0 16px', lineHeight: 1.6, color: '#6B7280' }}>
        Your license for <strong>{productName}</strong> expires on <strong>{expiresAt}</strong> — in {daysLeft} days.
      </Text>
      <Text style={{ margin: '0 0 16px', fontSize: 14, color: '#6B7280' }}>
        Renew now to avoid interruption. Your machines will soft-lock after the grace period ends.
      </Text>
      <Section style={{ textAlign: 'center', margin: '16px 0' }}>
        <Button className="btn" href="#">{tr.renew}</Button>
      </Section>
    </EmailLayout>
  );
}
