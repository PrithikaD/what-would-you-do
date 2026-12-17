'use client';
import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useSession } from './session';

export function Nav() {
  const path = usePathname();
  const { me } = useSession();
  const at = (...starts) => (starts.some((s) => path === s || path.startsWith(`${s}/`)) ? 'page' : undefined);
  return (
    <nav>
      <Link href="/history" aria-current={at('/history', '/day')}>History</Link>
      {me?.isOwner && <Link href="/edit" aria-current={at('/edit')}>Edit</Link>}
    </nav>
  );
}

// Pages used to live behind a #. Old links and bookmarks still land in the right place.
export function OldLinks() {
  const router = useRouter();
  useEffect(() => {
    const follow = () => {
      const [, name, day] = /^#(past|edit|day)(?:\/(\d{4}-\d{2}-\d{2}))?$/.exec(location.hash) || [];
      if (name === 'past') router.replace('/history');
      if (name === 'edit') router.replace(day ? `/edit/${day}` : '/edit');
      if (name === 'day' && day) router.replace(`/day/${day}`);
    };
    follow();
    addEventListener('hashchange', follow);
    return () => removeEventListener('hashchange', follow);
  }, [router]);
  return null;
}
