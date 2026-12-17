// The header, footer and sign-in box around every page except the privacy policy and terms.
import Link from 'next/link';
import { Nav, OldLinks } from '../../components/nav';
import { SessionProvider } from '../../components/session';
import { showPerson } from '../../lib/questions';
import { viewer } from '../../lib/viewer';

export default async function SiteLayout({ children }) {
  const me = showPerson(await viewer());
  return (
    // The Google client ID is public by design: the browser needs it to show the Google button.
    <SessionProvider me={me} googleClientId={process.env.GOOGLE_CLIENT_ID || null}>
      <OldLinks />
      <header>
        <Link href="/" className="mark" aria-label="What would you do, today’s question">WWYD</Link>
        <Nav />
      </header>
      <main id="main">{children}</main>
      <footer className="quiet"><Link href="/privacy">Privacy policy</Link> · <Link href="/terms">Terms of service</Link></footer>
    </SessionProvider>
  );
}
