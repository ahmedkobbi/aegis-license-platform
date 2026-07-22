import { EmailLayout } from '../layouts/email-layout.js';
import { Heading, Text, Button, Section } from '@react-email/components';

/**
 * New-machine-activation security alert — per §8.8:
 *   "new-machine-activation security alert"
 *
 * Sent when a new fingerprint activates a license for the first time.
 * This is the email that lets a customer catch unauthorized use quickly.
 */
export function NewMachineActivationEmail({ customerName, machineName, country, fingerprint, locale = 'en' }: {
  customerName: string; machineName: string; country: string; fingerprint: string; locale?: string;
}) {
  return (
    <EmailLayout preview={`New activation on ${machineName}`} locale={locale}>
      <Heading style={{ margin: '0 0 16px', fontSize: 22, fontWeight: 700 }}>Hi {customerName},</Heading>
      <Text style={{ margin: '0 0 16px', lineHeight: 1.6, color: '#6B7280' }}>
        A new machine was just activated on your license.
      </Text>
      <div className="callout">
        <div className="label">Machine</div>
        <div className="value">{machineName}</div>
        <div className="label" style={{ marginTop: 12 }}>Location</div>
        <div className="value">{country}</div>
        <div className="label" style={{ marginTop: 12 }}>Fingerprint</div>
        <div className="value" style={{ fontFamily: 'monospace', fontSize: 11 }}>{fingerprint}</div>
      </div>
      <Text style={{ margin: '16px 0', fontSize: 14, color: '#6B7280' }}>
        Wasn't you? Deactivate this machine immediately from your customer portal.
      </Text>
      <Section style={{ textAlign: 'center', margin: '16px 0' }}>
        <Button className="btn" href="#">Review activations</Button>
      </Section>
    </EmailLayout>
  );
}
