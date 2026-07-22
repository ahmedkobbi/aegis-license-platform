import { Html, Head, Body, Container, Section, Heading, Text, Button, Hr, Link, Preview } from '@react-email/components';
import type { ReactNode } from 'react';

/**
 * Base email layout — per master spec §8.8:
 *   "Every email sent in the recipient's locale."
 *   "React Email templates pulling from the same nestjs-i18n message
 *    catalog as the API — one source of truth."
 *
 * Per §6.1: One UI–inspired — Galaxy blue accent, heavy rounding,
 * soft ambient shadows translated to email-safe CSS.
 */

export interface EmailLayoutProps {
  preview: string;
  children: ReactNode;
  locale?: string;
  appName?: string;
}

export function EmailLayout({ preview, children, locale = 'en', appName = 'Aegis' }: EmailLayoutProps) {
  return (
    <Html lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      <Head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        <style>{`
          body { margin: 0; padding: 0; background: #F4F6FA; font-family: Inter, -apple-system, sans-serif; }
          .card { background: #ffffff; border-radius: 24px; overflow: hidden; box-shadow: 0 8px 24px rgba(0,0,0,0.06); }
          .header { background: linear-gradient(135deg, #0074E4, #0B5BB5); color: #ffffff; padding: 24px 32px; }
          .body { padding: 32px; color: #14161B; }
          .footer { padding: 16px 32px; font-size: 11px; color: #9AA3B2; text-align: center; }
          .btn { display: inline-block; background: #0074E4; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 9999px; font-weight: 600; }
          .callout { background: #EAF2FB; border-radius: 16px; padding: 16px 20px; margin: 16px 0; }
          .callout-warning { background: #FFF4E5; }
          .label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: #6B7280; margin-bottom: 4px; }
          .value { font-size: 16px; font-weight: 600; color: #14161B; }
        `}</style>
      </Head>
      <Preview>{preview}</Preview>
      <Body>
        <Container style={{ maxWidth: 560, margin: '0 auto', padding: '24px' }}>
          <div className="card">
            <div className="header">
              <Heading style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em' }}>
                🛡️ {appName}
              </Heading>
              <Text style={{ margin: '4px 0 0', fontSize: 12, opacity: 0.8 }}>
                Licensing &amp; Entitlement Platform
              </Text>
            </div>
            <div className="body">{children}</div>
            <Hr style={{ border: 'none', borderTop: '1px solid rgba(0,0,0,0.08)', margin: 0 }} />
            <div className="footer">
              <Text style={{ margin: 0 }}>
                You're receiving this email because you have an {appName}-managed license.
                <br />
                <Link href="#" style={{ color: '#0074E4', textDecoration: 'none' }}>Unsubscribe</Link>
                {' · '}
                <Link href="#" style={{ color: '#0074E4', textDecoration: 'none' }}>Privacy</Link>
                {' · '}
                <Link href="#" style={{ color: '#0074E4', textDecoration: 'none' }}>Terms</Link>
              </Text>
            </div>
          </div>
        </Container>
      </Body>
    </Html>
  );
}
