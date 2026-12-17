'use client';
import { useEffect } from 'react';

export default function ErrorPage({ error, retry }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <main id="main">
      <p className="date">The page didn’t load.</p>
      <p style={{ textAlign: 'center' }}><button onClick={() => retry()}>Try again</button></p>
    </main>
  );
}
