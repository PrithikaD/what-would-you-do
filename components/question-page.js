'use client';
// One day's question: headline, sticky prompt, picture, essay, then answering or what you answered.
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { longDate } from '../lib/dates';
import { After } from './after';
import { Answering } from './answering';
import { goTo } from './browser';
import { Star } from './drawings';
import { Essay, useNotes } from './essay';

export function QuestionPage({ question, mine: saved, past }) {
  const router = useRouter();
  const [mine, setMine] = useState(saved);
  const [notes, setNotes] = useNotes(question.day);
  const prompt = useRef(null);
  const answering = useRef(null);
  const justAnswered = useRef(false);

  // The question stays at the top while scrolling; the rest of the page needs to know how tall it is.
  useEffect(() => {
    const watch = new ResizeObserver(() => document.documentElement.style.setProperty('--stuck', `${prompt.current?.offsetHeight ?? 80}px`));
    watch.observe(prompt.current);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    if (justAnswered.current) goTo(answering.current.querySelector('.after'));
    justAnswered.current = false;
  }, [mine]);

  const said = question.prompt.match(/^(.*)\b(you)\b(.*)$/is);
  return (
    <>
      <p className="date">
        {question.field && <><Star />{question.field}</>}
        {past && `${question.field ? ' · ' : ''}${longDate(question.day)}`}
      </p>
      <h1>{question.headline}</h1>
      <h2 className="prompt" ref={prompt}><span>{said ? <>{said[1]}<em>{said[2]}</em>{said[3]}</> : question.prompt}</span></h2>
      <figure><img src={question.image} alt={question.imageAlt} /></figure>
      <Essay source={question.essay} notes={notes} setNotes={setNotes} />
      <div id="answering" ref={answering}>
        {mine
          ? <After day={question.day} mine={mine} setMine={setMine} notes={notes} />
          : <Answering question={question} notes={notes} onSubmitted={(answer) => { justAnswered.current = true; setMine(answer); router.refresh(); }} />}
      </div>
    </>
  );
}
