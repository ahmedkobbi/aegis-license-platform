import { EmailLayout } from '../layouts/email-layout.js';
import { Heading, Text, Button, Section } from '@react-email/components';

/** License expired — per §8.8: "expired" */
export function LicenseExpiredEmail({ customerName, productName, locale = 'en' }: { customerName: string; productName: string; locale?: string }) {
  return (
    <EmailLayout preview="Your license has expired" locale={locale}>
      <Heading style={{ margin: '0 0 16px', fontSize: 22, fontWeight: 700 }}>Hi {customerName},</Heading>
      <Text style={{ margin: '0 0 16px', lineHeight: 1.6, color: '#6B7280' }}>
        Your license for <strong>{productName}</strong> has expired.
      </Text>
      <div className="callout callout-warning">
        The app is now in read-only mode. Reactivate to restore full functionality.
      </div>
      <Section style={{ textAlign: 'center', margin: '16px 0' }}>
        <Button className="btn" href="#">Reactivate</Button>
      </Section>
    </EmailLayout>
  );
}
