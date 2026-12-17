'use client';
// Small helpers that only make sense in the browser.
import { useState } from 'react';

// Things kept on this device.
export const keep = {
  get(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ }
  },
};

export const isCalm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const goTo = (el) => el?.scrollIntoView({ behavior: isCalm() ? 'auto' : 'smooth', block: 'start' });

// ---------- talking to pages/api ----------
export class ApiError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}
async function send(method, action, data = {}) {
  let res;
  try {
    res = method === 'GET'
      ? await fetch(`/api/${action}?${new URLSearchParams(data)}`)
      : await fetch(`/api/${action}`, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
  } catch {
    throw new ApiError('You’re offline. Your writing is saved here. Try again when you’re back.', 0);
  }
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(out.error || 'That didn’t work. Try again.', res.status);
  return out;
}
export const get = (action, data) => send('GET', action, data);
export const post = (action, data) => send('POST', action, data);

export const errorText = (err) => {
  if (err instanceof ApiError) return err.message;
  console.error(err);
  return 'That didn’t work. Try again.';
};

// Runs an action from a button. `busy` is true while it works; put <Oops> where its error should show.
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (work) => {
    setError('');
    setBusy(true);
    try {
      return await work();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run, setError };
}
export const Oops = ({ error }) => (error ? <p className="error" role="alert">{error}</p> : null);
