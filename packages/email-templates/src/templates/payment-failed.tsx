import { EmailLayout } from '../layouts/email-layout.js';
import { Heading, Text, Button, Section } from '@react-email/components';

/** Payment failed — per §8.8: "payment failed" */
export function PaymentFailedEmail({ customerName, productName, amount, invoiceUrl, locale = 'en' }: {
  customerName: string; productName: string; amount: string; invoiceUrl: string; locale?: string;
}) {
  return (
    <EmailLayout preview="Payment failed — action required" locale={locale}>
      <Heading style={{ margin: '0 0 16px', fontSize: 22, fontWeight: 700 }}>Hi {customerName},</Heading>
      <Text style={{ margin: '0 0 16px', lineHeight: 1.6, color: '#6B7280' }}>
        We couldn't process your most recent payment of <strong>{amount}</strong> for <strong>{productName}</strong>.
      </Text>
      <div className="callout callout-warning">
        Your subscription is now in a 7-day grace period. Update your payment method to avoid suspension.
      </div>
      <Section style={{ textAlign: 'center', margin: '16px 0' }}>
        <Button className="btn" href={invoiceUrl}>Update payment method</Button>
      </Section>
    </EmailLayout>
  );
}
