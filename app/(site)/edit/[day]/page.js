import { notFound } from 'next/navigation';
import { Editor } from '../../../../components/editor';
import { today } from '../../../../lib/db';
import { isDay, questionOn, showQuestion } from '../../../../lib/questions';
import { viewer } from '../../../../lib/viewer';

export default async function EditDay({ params }) {
  if (!(await viewer())?.is_owner) return null;
  const { day } = await params;
  if (!isDay(day)) notFound();
  return <Editor key={day} day={day} today={today()} question={showQuestion(await questionOn(day))} />;
}
