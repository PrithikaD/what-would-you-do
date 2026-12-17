'use client';
// The essay, plus highlighting and notes. Highlights are kept on this device.
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { readEssay, withNotes } from '../lib/essay';
import { keep } from './browser';

export function useNotes(day) {
  const key = `wwyd:notes:${day}`;
  const [notes, setNotes] = useState([]);
  useEffect(() => { setNotes(keep.get(key, [])); }, [key]);
  const change = (next) => { keep.set(key, next); setNotes(next); };
  return [notes, change];
}

export function NotesBox({ notes }) {
  if (!notes.length) return null;
  return (
    <details className="quiet">
      <summary>Your highlights ({notes.length})</summary>
      <ul>{notes.map((n) => <li key={`${n.block}:${n.start}`}><mark>{n.text}</mark>{n.note && ` ${n.note}`}</li>)}</ul>
    </details>
  );
}

const sameSpot = (a, b) => a.block === b.block && a.start === b.start;

// What's selected right now, as one piece per paragraph.
function picked(area) {
  const sel = getSelection();
  if (!area || !sel.rangeCount || sel.isCollapsed || !sel.toString().trim()) return [];
  const range = sel.getRangeAt(0);
  return [...area.querySelectorAll('[data-block]')].filter((b) => range.intersectsNode(b)).map((b) => {
    const part = document.createRange();
    part.selectNodeContents(b);
    const before = part.cloneRange();
    if (b.contains(range.startContainer)) { part.setStart(range.startContainer, range.startOffset); before.setEnd(range.startContainer, range.startOffset); }
    else before.collapse(true);
    if (b.contains(range.endContainer)) part.setEnd(range.endContainer, range.endOffset);
    const start = before.toString().length;
    return { block: b.dataset.block, start, end: start + part.toString().length, text: part.toString() };
  }).filter((p) => p.text.trim());
}

export function Essay({ source, notes, setNotes }) {
  const blocks = useMemo(() => readEssay(source), [source]);
  const area = useRef(null);
  const pop = useRef(null);
  // null, {name: 'pick', parts, rect} after selecting text, or {name: 'note', note, rect} when writing a note.
  const [popup, setPopup] = useState(null);
  const close = () => setPopup(null);

  useEffect(() => {
    let timer;
    const inNote = () => !!pop.current?.querySelector('form');
    const onSelect = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (pop.current?.contains(document.activeElement)) return;
        const parts = picked(area.current);
        if (!parts.length) { if (!inNote()) close(); return; }
        setPopup({ name: 'pick', parts, rect: getSelection().getRangeAt(0).getBoundingClientRect() });
      }, 160);
    };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    const onClick = (e) => {
      if (e.target.isConnected && !pop.current?.contains(e.target) && !e.target.closest?.('mark.mine') && inNote()) close();
    };
    document.addEventListener('selectionchange', onSelect);
    document.addEventListener('keydown', onKey);
    document.addEventListener('click', onClick);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('selectionchange', onSelect);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('click', onClick);
    };
  }, []);

  // Keep the box under the words, and inside the window.
  useLayoutEffect(() => {
    if (!popup) return;
    const rect = popup.rect || area.current.querySelector(`mark.mine[data-spot="${popup.note.block}:${popup.note.start}"]`).getBoundingClientRect();
    const el = pop.current;
    el.style.left = `${Math.min(Math.max(8, rect.left), innerWidth - el.offsetWidth - 8) + scrollX}px`;
    el.style.top = `${rect.bottom + scrollY + 8}px`;
    el.querySelector('textarea')?.focus({ preventScroll: true });
  }, [popup]);

  const add = () => {
    // A new highlight swallows any it overlaps, and keeps their notes.
    let rest = notes;
    const fresh = popup.parts.map((p) => {
      const under = rest.filter((n) => n.block === p.block && n.start < p.end && n.end > p.start);
      rest = rest.filter((n) => !under.includes(n));
      return { ...p, note: under.map((n) => n.note).filter(Boolean).join(' ') };
    });
    getSelection().removeAllRanges();
    setNotes([...rest, ...fresh]);
    return fresh.at(-1);
  };
  const openNote = (note, el) => setPopup({ name: 'note', note, rect: el.getBoundingClientRect() });

  const words = (block, i) => (
    <p data-block={i}>
      {withNotes(block.parts, notes.filter((n) => n.block === String(i))).map((part, j) => {
        const inside = part.pieces.map(({ text, note }, k) => (note ? (
          <mark
            key={k} className={`mine${note.note ? ' noted' : ''}`} data-spot={`${note.block}:${note.start}`}
            tabIndex={0} role="button" aria-label={`Highlight: ${note.text}`}
            onClick={(e) => openNote(note, e.currentTarget)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); openNote(note, e.currentTarget); } }}
          >{text}</mark>
        ) : <span key={k}>{text}</span>));
        if (part.kind === 'mark') return <mark key={j}>{inside}</mark>;
        if (part.kind === 'link') return <a key={j} href={part.href} target="_blank" rel="noopener">{inside}</a>;
        return <span key={j}>{inside}</span>;
      })}
    </p>
  );

  return (
    <>
      <div className="essay" ref={area}>
        {blocks.map((block, i) => (block.quote
          ? <blockquote key={i}>{words(block, i)}{block.who && <cite>{block.who}</cite>}</blockquote>
          : <Fragment key={i}>{words(block, i)}</Fragment>))}
      </div>
      {popup && (
        <div id="pop" ref={pop}>
          {popup.name === 'pick' ? (
            <>
              <button onMouseDown={(e) => e.preventDefault()} onClick={() => { add(); close(); }}>Highlight</button>
              <button onMouseDown={(e) => e.preventDefault()} onClick={() => setPopup({ name: 'note', note: add() })}>Add a note</button>
            </>
          ) : (
            <NoteForm
              key={`${popup.note.block}:${popup.note.start}`} note={popup.note}
              save={(words) => { setNotes(notes.map((n) => (sameSpot(n, popup.note) ? { ...n, note: words } : n))); close(); }}
              remove={() => { setNotes(notes.filter((n) => !sameSpot(n, popup.note))); close(); }}
            />
          )}
        </div>
      )}
    </>
  );
}

function NoteForm({ note, save, remove }) {
  const field = useRef(null);
  return (
    <form onSubmit={(e) => { e.preventDefault(); save(field.current.value.trim()); }}>
      <textarea ref={field} defaultValue={note.note || ''} aria-label="Note" placeholder="Your note" />
      <div className="row">
        <button>Save note</button>
        <button type="button" onClick={remove}>Remove highlight</button>
      </div>
    </form>
  );
}
