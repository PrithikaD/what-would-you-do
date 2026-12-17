import Link from 'next/link';

export const metadata = {
  title: 'Terms of service',
  description: 'The terms for using What would you do?, a daily question site.',
};

export default function Terms() {
  return (
    <>
      <header>
        <Link href="/" className="mark" aria-label="What would you do, home">WWYD</Link>
        <nav><Link href="/">Today’s question</Link></nav>
      </header>
      <main className="policy">
        <h1>Terms of service</h1>
        <p className="quiet">Last updated December 16, 2026</p>

        <p><Link href="/">What would you do?</Link> is a free daily question site. Each day it shows a short essay about a real problem, and you write what you would do about it. By using the site you agree to these terms. If you don’t agree, please don’t use it. The <Link href="/privacy">privacy policy</Link> explains what the site collects and how it’s used.</p>

        <h2>Who can use it</h2>
        <p>Anyone can read the daily question. To answer, you sign in with a Google account. You must be at least 13, or older if your country sets a higher minimum age for using online services without a parent’s permission.</p>

        <h2>Your account</h2>
        <p>You choose a display name when you first sign in. Don’t pick a name that pretends to be someone else or is offensive. You’re responsible for what is posted from your account, so keep your Google account secure.</p>

        <h2>What you write</h2>
        <p>What you write stays yours. By submitting an answer, you let the site store it and show your final answer, with your display name, to other signed-in people who answered the same day’s question. You also let the site send your writing to Google’s Gemini service when you ask for guided questions, suggestions or feedback. That permission ends when your account is deleted.</p>
        <p>Only post what you have the right to share, and don’t include other people’s private information.</p>

        <h2>Things not to do</h2>
        <ul>
          <li>Post anything illegal, hateful, harassing, threatening or sexually explicit.</li>
          <li>Post spam, advertising or other people’s work as your own.</li>
          <li>Try to get into other people’s accounts or data, or get around the site’s limits.</li>
          <li>Overload, attack or scrape the site, or use automated tools to create accounts or answers.</li>
        </ul>
        <p>The person who runs the site may hide any answer from other people, and may remove an account that breaks these terms.</p>

        <h2>AI feedback</h2>
        <p>Guided questions, “I’m stuck” suggestions and feedback are written by an AI model. They can be wrong, incomplete or outdated, and they aren’t professional advice. Check anything important before you rely on it.</p>

        <h2>The questions and essays</h2>
        <p>The daily questions and essays are written for this site, and quotations in them belong to the people quoted. You can share links to them, but please don’t copy them wholesale elsewhere.</p>

        <h2>No guarantees</h2>
        <p>The site is provided free, as it is, with no promises that it will always be available, error-free or keep your data forever. Features may change, and the site may close. To the extent the law allows, the person who runs it isn’t liable for any loss that comes from using it, or from not being able to use it.</p>

        <h2>Leaving</h2>
        <p>You can stop using the site at any time. To have your account and everything you wrote deleted, follow the steps in the <Link href="/privacy">privacy policy</Link>.</p>

        <h2>Changes</h2>
        <p>If these terms change, this page will be updated and the date at the top will change. Using the site after a change means you accept the new terms.</p>

        <h2>Contact</h2>
        <p>Questions about these terms: <a href="mailto:prithika.devarajan@gmail.com">prithika.devarajan@gmail.com</a>.</p>

        <p className="quiet back"><Link href="/">Back to today’s question</Link> · <Link href="/privacy">Privacy policy</Link></p>
      </main>
    </>
  );
}
