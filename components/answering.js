'use client';
// Choosing a way to answer, then one box at a time. Unsent writing is kept on this device.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TOOLKIT } from '../lib/toolkit';
import { Oops, isCalm, keep, post, useAction } from './browser';
import { Builder } from './builder';
import { Arrow, Face } from './drawings';
import { NotesBox } from './essay';
import { useSession } from './session';

const FIRST = 'What’s the cause of the problem? Why?';
const WHYS = 2; // how many plain "Why?" boxes follow before Gemini writes the questions
const MOST = 10; // after this many boxes, move to the final answer

const MODES = [
  ['one', 'Freestyle'],
  ['guided', 'Our template'],
  ['own', 'Your template'],
];

// A draft is {mode, work: {one, guided, own}, template}. Each list in work holds boxes: {q, a, tool, given, final}.
const EMPTY = { mode: null, work: { one: [], guided: [], own: [] } };
const filled = (steps) => steps.filter((s) => s.a.trim());
const withSteps = (draft, mode, steps) => ({ ...draft, work: { ...draft.work, [mode]: steps } });

function useDraft(day) {
  const key = `wwyd:draft:${day}`;
  const [draft, setDraft] = useState(EMPTY);
  const latest = useRef(EMPTY); // always current, even inside something that has been waiting on the server
  useEffect(() => { latest.current = keep.get(key, EMPTY); setDraft(latest.current); }, [key]);
  const change = (fn) => {
    latest.current = fn(latest.current);
    keep.set(key, latest.current);
    setDraft(latest.current);
  };
  return [draft, change, latest];
}

// One steady, eased scroll that nothing else can interrupt or fight. Stops if they scroll themselves.
let gliding = 0;
function glide(el, then) {
  cancelAnimationFrame(gliding);
  const stuck = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--stuck')) || 0;
  const from = scrollY;
  const to = Math.max(0, Math.min(el.getBoundingClientRect().top + scrollY - stuck, document.documentElement.scrollHeight - innerHeight));
  const dist = to - from;
  if (isCalm() || Math.abs(dist) < 2) { scrollTo({ top: to, behavior: 'instant' }); then?.(); return; }
  const ms = Math.min(1200, 550 + Math.abs(dist) * 0.45);
  const t0 = performance.now();
  const stop = () => { cancelAnimationFrame(gliding); removeEventListener('wheel', stop); removeEventListener('touchstart', stop); removeEventListener('keydown', stop); then?.(); then = null; };
  addEventListener('wheel', stop, { passive: true });
  addEventListener('touchstart', stop, { passive: true });
  addEventListener('keydown', stop);
  const tick = (now) => {
    const p = Math.min(1, (now - t0) / ms);
    const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    scrollTo({ top: from + dist * e, behavior: 'instant' });
    if (p < 1) gliding = requestAnimationFrame(tick); else stop();
  };
  gliding = requestAnimationFrame(tick);
}

export function Answering({ question, notes, onSubmitted }) {
  const { signIn } = useSession();
  const [draft, change, latest] = useDraft(question.day);
  const work = useRef(null);
  const moving = useRef(null);
  const { mode } = draft;
  const steps = mode ? draft.work[mode] : [];

  // Changes the draft, then glides to the newest box.
  const move = (fn) => {
    const held = [...work.current.querySelectorAll('.step textarea')].at(-1);
    moving.current = { id: held?.id, top: held?.getBoundingClientRect().top };
    change(fn);
  };
  useLayoutEffect(() => {
    const held = moving.current;
    moving.current = null;
    const last = work.current.lastElementChild;
    if (!held || !last) return;
    // Keep the box they just wrote in exactly the same spot while the page changes, so nothing jumps.
    const again = held.id && document.getElementById(held.id);
    if (again) scrollTo({ top: scrollY + again.getBoundingClientRect().top - held.top, behavior: 'instant' });
    if (!isCalm()) last.classList.add('enter');
    last.querySelector('textarea, input, button')?.focus({ preventScroll: true });
    // The arrow under the box they just finished waits until the glide is over.
    const before = last.previousElementSibling?.querySelector(':scope > .arrow');
    before?.classList.add('wait');
    glide(last, () => before?.classList.remove('wait'));
  }, [draft]);

  const choose = (id) => move((d) => {
    const next = { ...d, mode: id };
    if (id === 'one' && !d.work.one.length) return withSteps(next, id, [{ q: question.prompt, a: '', final: true }]);
    if (id === 'guided' && !d.work.guided.length) return withSteps(next, id, [{ q: FIRST, a: '' }]);
    return next;
  });
  const edit = (i, more) => change((d) => withSteps(d, mode, d.work[mode].map((s, j) => (j === i ? { ...s, ...more } : s))));
  const ask = (q) => {
    const more = (d) => withSteps(d, mode, [...d.work[mode], { q, a: '' }]);
    // If they switched modes while waiting for Gemini, add the box without dragging them back to it.
    if (latest.current.mode === mode) move(more); else change(more);
  };
  const finish = () => move((d) => withSteps(d, mode, [...filled(d.work[mode]), { q: question.prompt, a: '', final: true }]));

  const advance = async (setReading) => {
    const n = steps.length;
    if (mode === 'own') {
      const q = draft.template.questions[n];
      return q ? ask(q) : finish();
    }
    if (n >= MOST) return finish();
    if (n <= WHYS) return ask('Why?');
    if (!(await signIn())) return;
    setReading(true);
    try {
      ask((await post('next', { day: question.day, steps: filled(latest.current.work[mode]) })).question);
    } finally {
      setReading(false);
    }
  };
  const submit = async () => {
    if (!(await signIn())) return;
    const { mine } = await post('submit', { day: question.day, mode, steps: filled(latest.current.work[mode]) });
    change(() => EMPTY);
    onSubmitted(mine);
  };
  const stuck = async (i, setLooking) => {
    if (!(await signIn())) return;
    setLooking(true);
    try {
      edit(i, { given: (await post('stuck', { day: question.day, steps: latest.current.work[mode] })).items });
    } finally {
      setLooking(false);
    }
  };
  const startTemplate = (template) => move((d) => ({ ...withSteps(d, 'own', [{ q: template.questions[0], a: '' }]), template }));

  return (
    <>
      <div className="modes">
        {MODES.map(([id, label]) => (
          <button key={id} aria-pressed={mode === id} onClick={() => choose(id)}><Face /><b>{label}</b></button>
        ))}
      </div>
      <div id="work" ref={work}>
        {mode === 'own' && !steps.length ? <Builder use={startTemplate} /> : steps.map((step, i) => (
          <Step
            key={`${mode}-${i}`} step={step} i={i} live={i === steps.length - 1} only={steps.length === 1}
            guided={mode === 'guided'} anyFilled={filled(steps).length > 0} prompt={question.prompt} notes={notes}
            edit={(more) => edit(i, more)} advance={advance} finish={finish} submit={submit} stuck={(set) => stuck(i, set)}
          />
        ))}
      </div>
    </>
  );
}

// One box. Only the last one is "live".
function Step({ step, i, live, only, guided, anyFilled, prompt, notes, edit, advance, finish, submit, stuck }) {
  const field = useRef(null);
  const [reading, setReading] = useState(false);
  const [looking, setLooking] = useState(false);
  const main = useAction();
  const help = useAction();

  // Grows with the writing where the browser can't do it alone.
  useLayoutEffect(() => {
    if (CSS.supports('field-sizing', 'content')) return;
    field.current.style.height = 'auto';
    field.current.style.height = `${field.current.scrollHeight + 2}px`;
  }, [step.a]);

  return (
    <section className={live ? 'step' : 'step done'}>
      {step.q !== prompt && <h3><label htmlFor={`box-${i}`}>{step.q}</label></h3>}
      {step.final && !only && (
        <p className="quiet" style={{ textAlign: 'center', margin: '-8px 0 14px' }}>An idea, a problem you noticed or an insight all count.</p>
      )}
      {/* The toolkit hint sits inside the empty box and gives way as soon as they type. */}
      <textarea
        ref={field} id={`box-${i}`} maxLength={6000} aria-label={step.q} value={step.a}
        placeholder={TOOLKIT.find((t) => t.name === step.tool)?.how || ''} onChange={(e) => edit({ a: e.target.value })}
      />
      <div className="under">
        <select aria-label="Toolkit" value={step.tool || ''} onChange={(e) => edit({ tool: e.target.value || undefined })}>
          <option value="">Toolkit</option>
          {TOOLKIT.map((t) => <option key={t.name}>{t.name}</option>)}
        </select>
        <div className="row">
          {guided && live && (
            <button disabled={help.busy} onClick={() => help.run(() => stuck(setLooking))}>{looking ? 'Looking…' : 'I’m stuck'}</button>
          )}
          {live && step.final && (
            <button className="finish" disabled={main.busy || !step.a.trim()} onClick={() => main.run(submit)}>I finished →</button>
          )}
          <Oops error={help.error || (step.final && main.error)} />
        </div>
      </div>
      <p className="quiet how" />
      <div>
        {step.given && (
          <>
            <ul className="given">{step.given.map((g, j) => <li key={j}>{g.name}<p className="quiet">{g.what}</p></li>)}</ul>
            <p className="quiet">These come from Gemini. Check anything you plan to rely on.</p>
          </>
        )}
      </div>
      {live && <NotesBox notes={notes} />}
      {live && !step.final && (
        <div className="go">
          <button className="next" disabled={main.busy || !step.a.trim()} onClick={() => main.run(() => advance(setReading))}>
            {reading ? 'Reading what you wrote…' : 'Next question'}<Arrow />
          </button>
          {guided && i > 0 && anyFilled && <button onClick={finish}>I’m ready to answer</button>}
          <Oops error={main.error} />
        </div>
      )}
      {!live && <Arrow />}
    </section>
  );
}
