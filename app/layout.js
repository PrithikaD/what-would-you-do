import './fonts.css';
import './style.css';

const description = 'A daily question: read a short essay about a real problem, then write what you would do. Sign in with Google to save your answers and get feedback.';

export const metadata = {
  metadataBase: new URL(process.env.SITE_URL || 'https://what-would-you-do-ten.vercel.app'),
  title: { default: 'What would you do?', template: '%s · What would you do?' },
  description,
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
