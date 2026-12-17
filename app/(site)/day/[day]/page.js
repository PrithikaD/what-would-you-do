// One day's question, at its own address: /day/2026-12-16
import { cache } from 'react';
import { notFound } from 'next/navigation';
import { QuestionPage } from '../../../../components/question-page';
import { today } from '../../../../lib/db';
import { isDay, myAnswer, outQuestion, showAnswer, showQuestion } from '../../../../lib/questions';
import { viewer } from '../../../../lib/viewer';

const find = cache(async (day) => (isDay(day) ? outQuestion(day) : undefined));

export async function generateMetadata({ params }) {
  const q = showQuestion(await find((await params).day));
  if (!q) return {};
  return {
    title: q.headline,
    description: q.prompt,
    alternates: { canonical: `/day/${q.day}` },
    openGraph: { title: q.headline, description: q.prompt, images: [q.image], url: `/day/${q.day}` },
    twitter: { card: 'summary_large_image' },
  };
}

export default async function Day({ params }) {
  const { day } = await params;
  const [person, question] = await Promise.all([viewer(), find(day)]);
  if (!question) notFound();
  const mine = showAnswer(await myAnswer(person, question));
  return <QuestionPage key={day} question={showQuestion(question)} mine={mine} past={day !== today()} />;
}
