// Today's question.
import { cache } from 'react';
import { QuestionPage } from '../../components/question-page';
import { currentQuestion, myAnswer, showAnswer, showQuestion } from '../../lib/questions';
import { viewer } from '../../lib/viewer';

export const dynamic = 'force-dynamic'; // the question changes every day, so never freeze it at build time

const find = cache(currentQuestion); // the link preview and the page share one lookup

export async function generateMetadata() {
  const q = showQuestion(await find());
  return q ? { openGraph: { title: q.headline, description: q.prompt, images: [q.image], url: '/' }, twitter: { card: 'summary_large_image' } } : {};
}

export default async function Today() {
  const [person, question] = await Promise.all([viewer(), find()]);
  if (!question) return <p className="date">No question yet. Check back soon.</p>;
  const mine = showAnswer(await myAnswer(person, question));
  return <QuestionPage key={question.day} question={showQuestion(question)} mine={mine} />;
}
