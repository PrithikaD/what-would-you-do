// Every question written so far, newest first. Each one opens to edit.
import Link from 'next/link';
import { PickDay } from '../../../components/editor';
import { longDate } from '../../../lib/dates';
import { today } from '../../../lib/db';
import { questionList } from '../../../lib/questions';
import { viewer } from '../../../lib/viewer';

export default async function EditList() {
  if (!(await viewer())?.is_owner) return null;
  const now = today();
  const next = new Date(`${now}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const when = (d) => `${longDate(d)}${d > now ? ', coming up' : d === now ? ', today' : ''}`;
  return (
    <div className="past">
      <h1>Your questions</h1>
      <PickDay first={next.toISOString().slice(0, 10)} />
      <div className="entries">
        {(await questionList()).map((q) => (
          <Link className="entry" key={q.day} href={`/edit/${q.day}`}><span>{q.headline}</span><span className="quiet">{when(q.day)}</span></Link>
        ))}
      </div>
    </div>
  );
}
