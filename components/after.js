'use client';
// What you see once you've answered: your answer, feedback, and what others said.
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Oops, get, goTo, post, useAction } from './browser';
import { Tongue, Wow } from './drawings';
import { NotesBox } from './essay';
import { useSession } from './session';

export function After({ day, mine, setMine, notes }) {
  const router = useRouter();
  const { busy, error, run } = useAction();
  const [showGrade, setShowGrade] = useState(!!mine.grade);
  const [others, setOthers] = useState(null);
  const othersBox = useRef(null);
  const gradeButton = useRef(null);
  const othersButton = useRef(null);
  const refocus = useRef(null);

  useEffect(() => { if (others) goTo(othersBox.current); }, [!!others]);
  // After closing something, put the keyboard back on the button that opened it.
  useEffect(() => { refocus.current?.current?.focus(); refocus.current = null; }, [showGrade, others]);

  const [reading, setReading] = useState(false);
  const feedback = async () => {
    if (!mine.grade) {
      setReading(true);
      try {
        const { grade } = await post('grade', { id: mine.id });
        setMine({ ...mine, grade });
        router.refresh();
      } finally { setReading(false); }
    }
    setShowGrade(true);
  };

  return (
    <section className="after">
      {mine.steps.length > 1 && (
        <div className="flow">
          {mine.steps.slice(0, -1).map((s, i) => (
            <div className="qa" key={i}>
              <p className="quiet">{s.q}</p>
              <p className="said">{s.a}</p>
              {s.tool && <p className="quiet">Toolkit: {s.tool}</p>}
            </div>
          ))}
        </div>
      )}
      <h3>What would you do:</h3>
      <p className="said">{mine.steps.at(-1).a}</p>
      <NotesBox notes={notes} />
      <div className="stack">
        {!showGrade && <button ref={gradeButton} className="plain" disabled={busy} onClick={() => run(feedback)}><Wow /><span>{reading ? 'Reading your answer…' : 'Get feedback'}</span></button>}
        {!others && <button ref={othersButton} className="plain" disabled={busy} onClick={() => run(async () => setOthers((await get('others', { day })).answers))}><Tongue />See what others did</button>}
        <Oops error={error} />
      </div>
      {showGrade && mine.grade && <Grade grade={mine.grade} close={() => { refocus.current = gradeButton; setShowGrade(false); }} />}
      <div ref={othersBox}>
        {others && (
          <div className="others">
            <h3>What others would do</h3>
            {others.length
              ? <ul>{others.map((a) => <Other key={a.id} answer={a} gone={() => setOthers((all) => all.filter((x) => x !== a))} />)}</ul>
              : <p className="quiet">You’re the first to answer today. Come back later to read the rest.</p>}
            <div className="row"><button className="quiet" onClick={() => { refocus.current = othersButton; setOthers(null); }}>Close others’ answers</button></div>
          </div>
        )}
      </div>
    </section>
  );
}

function Grade({ grade, close }) {
  return (
    <div className="grade">
      <h3>Feedback:</h3>
      <div className="feedback">{(grade.feedback || []).map((p, i) => <p key={i}>{p}</p>)}</div>
      {grade.ideas?.length > 0 && (
        <div className="ideas">
          <p className="push">Some ways to take it further:</p>
          <ul>{grade.ideas.map((idea, i) => <li key={i}>{idea}</li>)}</ul>
        </div>
      )}
      <div className="row"><button className="quiet" onClick={close}>Close feedback</button></div>
    </div>
  );
}

function Other({ answer, gone }) {
  const { me } = useSession();
  const { busy, error, run } = useAction();
  return (
    <li>
      <p className="said">{answer.answer}</p>
      <p className="quiet">{answer.tool ? `${answer.name}, using ${answer.tool.toLowerCase()}` : answer.name}</p>
      {me?.isOwner && <button className="quiet" disabled={busy} onClick={() => run(async () => { await post('hide', { id: answer.id }); gone(); })}>Hide from everyone</button>}
      <Oops error={error} />
    </li>
  );
}
