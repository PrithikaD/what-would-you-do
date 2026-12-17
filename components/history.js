'use client';
import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { longDate } from '../lib/dates';
import { Oops, useAction } from './browser';
import { useSession } from './session';

const iso = (d) => d.toISOString().slice(0, 10);

// A year of squares, one per day, green when they answered.
export function Grid({ days, today, label }) {
  const box = useRef(null);
  useEffect(() => { box.current.scrollLeft = box.current.scrollWidth; }, []);
  const answered = new Set(days);
  const end = new Date(`${today}T00:00:00Z`);
  const at = new Date(end);
  at.setUTCDate(at.getUTCDate() - 52 * 7 - at.getUTCDay());
  const cells = [];
  let month = -1;
  for (; at <= end; at.setUTCDate(at.getUTCDate() + 1)) {
    const day = iso(at);
    if (at.getUTCDay() === 0) {
      const m = at.getUTCMonth();
      cells.push(<b key={`m${day}`}>{m !== month && cells.length ? at.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }) : ''}</b>);
      month = m;
    }
    const yes = answered.has(day);
    cells.push(<i key={day} title={`${longDate(day)}: ${yes ? 'answered' : 'no answer'}`} style={yes ? { background: '#2f9b46' } : undefined} />);
  }
  return <div className="grid" ref={box} role="img" aria-label={label}><div>{cells}</div></div>;
}

export function SignIn() {
  const { signIn } = useSession();
  return <button className="solid" onClick={signIn}>Sign in</button>;
}

export function SignOut() {
  const { signOut } = useSession();
  const { busy, error, run } = useAction();
  return <><button className="quiet" disabled={busy} onClick={() => run(signOut)}>Sign out</button><Oops error={error} /></>;
}

// Opens the sign-in box straight away. Closing it goes back to today's question.
export function MustSignIn() {
  const router = useRouter();
  const { signIn } = useSession();
  useEffect(() => { signIn().then((ok) => { if (!ok) router.replace('/'); }); }, []);
  return null;
}
