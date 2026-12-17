import Link from 'next/link';

export const metadata = {
  title: 'Privacy policy',
  description: 'What What would you do? collects when you sign in with Google and use the app, how it is used, stored and shared, and how to have it deleted.',
};

export default function Privacy() {
  return (
    <>
      <header>
        <Link href="/" className="mark" aria-label="What would you do, home">WWYD</Link>
        <nav><Link href="/">Today’s question</Link></nav>
      </header>
      <main className="policy">
        <h1>Privacy policy</h1>
        <p className="quiet">Last updated December 16, 2026</p>

        <p><Link href="/">What would you do?</Link> is a daily question site. Each day it shows a short essay about a real problem, and you write what you would do about it. This page says what the site collects, why, who else handles it and how to have it deleted.</p>

        <h2>What we get when you sign in with Google</h2>
        <p>You can read the daily question without an account. To answer, you sign in with Google. Google then sends us:</p>
        <ul>
          <li>your <strong>Google account ID</strong>, a number that tells us it’s the same account next time</li>
          <li>your <strong>email address</strong></li>
          <li>your <strong>name</strong></li>
        </ul>
        <p>We store your Google account ID and your email address. We use your Google name only to fill in the name box the first time you sign in. What we store is the display name you choose there, and you can choose any name. We don’t ask for your password, contacts, files or any other access to your Google account.</p>

        <h2>What we store when you use the app</h2>
        <ul>
          <li><strong>Your answers</strong>: everything you write and submit, including the steps of a guided answer, and the day you answered.</li>
          <li><strong>Feedback</strong> written for your answer, if you ask for it.</li>
          <li><strong>Templates</strong>: lists of questions you save.</li>
          <li><strong>Daily counts</strong>: how many times your account used the AI help each day, and how many accounts were created from each IP address each day. These set limits and stop abuse.</li>
          <li><strong>A sign-in cookie</strong> named <code>wwyd</code>. It holds your account number and an expiry date, is signed so it can’t be forged, and lasts a year or until you sign out.</li>
        </ul>
        <p>Writing you haven’t submitted yet, highlights and notes are kept only in your browser’s storage on your device. They aren’t sent to us, and clearing your browser data removes them.</p>
        <p>There are no ads, no analytics and no tracking cookies.</p>

        <h2>How it’s used</h2>
        <ul>
          <li>To sign you in and keep you signed in.</li>
          <li>To save your answers and show you your history.</li>
          <li>To show your <strong>final answer</strong>, with your display name, to other signed-in people who have answered the same day’s question. The steps you wrote on the way stay private. Your email address is never shown to other people.</li>
          <li>To write guided questions, suggestions and feedback when you ask for them (see Gemini below).</li>
          <li>To let the person who runs the site manage it. They can see what’s stored and can hide an answer from other people.</li>
        </ul>
        <p>We don’t sell your information, use it for advertising or share it with anyone except the services below.</p>

        <h2>Who else handles it</h2>
        <ul>
          <li><strong>Vercel</strong> hosts the site and runs its server code. Like any web host, it handles your IP address and requests as they pass through.</li>
          <li><strong>Supabase</strong> hosts the database where accounts, answers, feedback, templates and daily counts are kept.</li>
          <li><strong>Google</strong> runs the sign-in. When you open the sign-in box, your browser loads Google’s sign-in script, and Google’s own privacy policy applies to that.</li>
          <li><strong>Google Gemini</strong> writes the guided questions, the “I’m stuck” suggestions and the feedback. When you use one of these, the day’s question and essay and what you have written for it are sent to Google’s Gemini API. Your name and email address are not included. Google handles that text under its Gemini API terms, which, depending on the plan, can let Google keep it for a time and use it to improve its products. If you’d rather it didn’t, answer in one box (“Freestyle”) or with your own template, and don’t ask for feedback.</li>
        </ul>

        <h2>How long it’s kept</h2>
        <p>Your account, answers, feedback and templates are kept until you ask us to delete them. Deleting a template in the app removes it straight away.</p>

        <h2>Deleting your information</h2>
        <p>To delete your account, email <a href="mailto:prithika.devarajan@gmail.com?subject=Delete%20my%20What%20would%20you%20do%20account">prithika.devarajan@gmail.com</a> from the Google address you sign in with, and say you want it deleted. We delete your account together with all of its answers, feedback and templates, usually within 30 days, and reply to confirm. You can also ask what we hold about you, or ask us to correct it, the same way.</p>
        <p>You can also remove the site’s access at any time from your Google account, under Security, “Your connections to third-party apps and services”. That stops future sign-ins but doesn’t delete what’s already stored. To delete that, email us.</p>

        <h2>Changes</h2>
        <p>If this policy changes, this page will be updated and the date at the top will change.</p>

        <p className="quiet back"><Link href="/">Back to today’s question</Link> · <Link href="/terms">Terms of service</Link></p>
      </main>
    </>
  );
}
