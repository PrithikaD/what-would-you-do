'use client';
// Who is signed in, and the sign-in box. Any component can call useSession().
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ApiError, Oops, errorText, post, useAction } from './browser';

const Session = createContext(null);
export const useSession = () => useContext(Session);

// Loads Google's sign-in script once, the first time someone needs it.
let googleReady = null;
let onGoogle = () => {};
function loadGoogle(clientId) {
  if (!clientId) return Promise.reject(new ApiError('Google sign-in isn’t set up yet.'));
  return googleReady ??= new Promise((ok, fail) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => {
      window.google.accounts.id.initialize({ client_id: clientId, callback: (r) => onGoogle(r.credential) });
      ok();
    };
    script.onerror = () => { googleReady = null; fail(new ApiError('Google sign-in didn’t load. Check your connection and try again.')); };
    document.head.append(script);
  });
}

export function SessionProvider({ me: fromServer, googleClientId, children }) {
  const router = useRouter();
  const [me, setMe] = useState(fromServer);
  const [step, setStep] = useState(null); // null, {name: 'google'} or {name: 'name', credential, suggestion}
  const dialog = useRef(null);
  const latest = useRef(fromServer);
  const done = useRef(() => {});

  const become = (person) => { latest.current = person; setMe(person); };
  useEffect(() => { become(fromServer); }, [fromServer]);
  useEffect(() => { if (step && !dialog.current.open) dialog.current.showModal(); }, [step]);

  // Resolves to true once they're signed in, or false if they close the box.
  const signIn = () => {
    if (latest.current) return Promise.resolve(true);
    return new Promise((resolve) => {
      done.current = resolve;
      setStep({ name: 'google' });
    });
  };
  const finish = (person) => {
    become(person);
    dialog.current.close();
    router.refresh();
  };
  const signOut = async () => {
    await post('signout');
    become(null);
    router.push('/');
    router.refresh();
  };

  return (
    <Session value={{ me, signIn, signOut }}>
      {children}
      <dialog ref={dialog} onClose={() => { setStep(null); done.current(!!latest.current); }}>
        {step?.name === 'google' && <GoogleStep clientId={googleClientId} finish={finish} askName={(more) => setStep({ name: 'name', ...more })} />}
        {step?.name === 'name' && <NameStep {...step} finish={finish} />}
      </dialog>
    </Session>
  );
}

function GoogleStep({ clientId, finish, askName }) {
  const spot = useRef(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let here = true;
    onGoogle = async (credential) => {
      setError('');
      try {
        const out = await post('google', { credential });
        if (out.needName) askName({ credential, suggestion: out.suggestion });
        else finish(out.me);
      } catch (err) { setError(errorText(err)); }
    };
    loadGoogle(clientId).then(
      () => here && window.google.accounts.id.renderButton(spot.current, { theme: 'outline', size: 'large', shape: 'rectangular', text: 'continue_with', width: 280 }),
      (err) => here && setError(errorText(err)));
    return () => { here = false; };
  }, []);
  return (
    <div>
      <h2>Save your answers</h2>
      <p className="quiet">Sign in with Google to keep your answers and history.</p>
      <div className="google" ref={spot} />
      <Oops error={error} />
    </div>
  );
}

// First time only: they must pick the name that shows next to their answers.
function NameStep({ credential, suggestion, finish }) {
  const field = useRef(null);
  const { busy, error, run } = useAction();
  useEffect(() => { field.current.focus(); field.current.select(); }, []);
  return (
    <form onSubmit={(e) => {
      e.preventDefault();
      run(async () => finish((await post('google', { credential, name: field.current.value })).me));
    }}>
      <h2>One more thing</h2>
      <p className="quiet">Pick a name. It shows next to your answers. Your email stays private.</p>
      <label>Name<input ref={field} name="name" required minLength={2} maxLength={40} defaultValue={suggestion || ''} autoComplete="nickname" /></label>
      <div className="row"><button className="solid" disabled={busy}>Create account</button></div>
      <Oops error={error} />
    </form>
  );
}
