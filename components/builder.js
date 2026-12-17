'use client';
// Writing, saving and reusing your own list of questions.
import { useEffect, useRef, useState } from 'react';
import { ApiError, Oops, get, post, useAction } from './browser';
import { useSession } from './session';

export function Builder({ use }) {
  const { me, signIn } = useSession();
  const [lines, setLines] = useState([{ id: 0, q: 'What’s strange about this?' }, { id: 1, q: '' }]);
  const [name, setName] = useState('');
  const [saved, setSaved] = useState([]);
  const list = useRef(null);
  const nextId = useRef(2);
  const { busy, error, run } = useAction();

  const signedIn = !!me;
  useEffect(() => {
    if (signedIn) get('templates').then((out) => setSaved(out.templates), () => {});
  }, [signedIn]);
  useEffect(() => {
    if (nextId.current > 2) list.current.querySelector('li:last-child input')?.focus();
  }, [nextId.current]);

  const start = async () => {
    const questions = lines.map((l) => l.q.trim()).filter(Boolean);
    if (!questions.length) throw new ApiError('Add at least one question.');
    if (!(await signIn())) return;
    use((await post('template', { name, questions })).template);
  };

  return (
    <section className="builder">
      <h3>Your questions</h3>
      <p className="quiet">You’ll see them one at a time, then write your answer.</p>
      <ul className="saved">
        {saved.map((t) => <Saved key={t.id} template={t} use={use} gone={() => setSaved((all) => all.filter((x) => x !== t))} />)}
      </ul>
      <ol ref={list}>
        {lines.map((l) => (
          <li key={l.id}>
            <input
              value={l.q} maxLength={300} aria-label="Question" placeholder="What would you ask yourself?"
              onChange={(e) => setLines(lines.map((x) => (x.id === l.id ? { ...x, q: e.target.value } : x)))}
            />
            <button type="button" onClick={() => setLines(lines.filter((x) => x.id !== l.id))}>Remove</button>
          </li>
        ))}
      </ol>
      <div className="row"><button onClick={() => setLines([...lines, { id: nextId.current++, q: '' }])}>Add a question</button></div>
      <label>Name this template<input value={name} maxLength={60} placeholder="My template" onChange={(e) => setName(e.target.value)} /></label>
      <div className="row">
        <button className="solid" disabled={busy} onClick={() => run(start)}>Save and start</button>
        <Oops error={error} />
      </div>
    </section>
  );
}

function Saved({ template, use, gone }) {
  const { busy, error, run } = useAction();
  return (
    <li>
      <button onClick={() => use(template)}>{template.name}</button>
      <button className="quiet" disabled={busy} onClick={() => run(async () => { await post('untemplate', { id: template.id }); gone(); })}>Delete</button>
      <Oops error={error} />
    </li>
  );
}
