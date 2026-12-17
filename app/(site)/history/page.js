import Link from 'next/link';
import { Star } from '../../../components/drawings';
import { Grid, SignIn, SignOut } from '../../../components/history';
import { longDate } from '../../../lib/dates';
import { today } from '../../../lib/db';
import { pastAnswers } from '../../../lib/questions';
import { viewer } from '../../../lib/viewer';

export const metadata = { title: 'History' };

export default async function History() {
  const person = await viewer();
  if (!person) {
    return (
      <div className="past">
        <h1>History<Star /></h1>
        <p style={{ margin: '14px 0 20px' }}>Sign in to see what you’ve written and how often.</p>
        <SignIn />
      </div>
    );
  }
  const answers = await pastAnswers(person);
  return (
    <div className="past">
      <h1>Hey {person.name}, here’s what you did<Star /></h1>
      {!answers.length && <p className="quiet" style={{ marginTop: 8 }}>Nothing here yet. Your first answer will fill today’s square.</p>}
      <Grid days={answers.map((a) => a.answeredOn)} today={today()} label={`${answers.length} answer${answers.length === 1 ? '' : 's'} in your history`} />
      <div className="entries">
        {answers.map((a) => (
          <Link className="entry" key={a.id} href={`/day/${a.day}`}><span>{a.headline}</span><span className="quiet">{longDate(a.answeredOn)}</span></Link>
        ))}
      </div>
      <div className="row" style={{ marginTop: 40 }}><SignOut /></div>
    </div>
  );
}
