// Database lookups shared by the pages in app/ and the endpoints in pages/api/.
import { sql, today } from './db.js';
import { isOwnerEmail } from './auth.js';

export const isDay = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value || '') && !Number.isNaN(Date.parse(value));

export const FIELDS = `day, field, headline, prompt, essay, image_alt, image is not null as has_image,
  (extract(epoch from updated_at) * 1000)::bigint as version`;

// What the browser is allowed to see of each row.
export const showQuestion = (q) =>
  q && {
    day: q.day,
    field: q.field,
    headline: q.headline,
    prompt: q.prompt,
    essay: q.essay,
    imageAlt: q.image_alt,
    image: q.has_image ? `/api/image?day=${q.day}&v=${q.version}` : '/sample.jpg',
  };

export const showAnswer = (a) =>
  a && {
    id: a.id,
    day: a.question_day,
    answeredOn: a.answered_on,
    mode: a.mode,
    steps: a.steps,
    grade: a.grade,
  };

export const showPerson = (p) => p && { id: p.id, name: p.name, isOwner: !!(p.is_owner || isOwnerEmail(p.email)) };

// The latest question that is out. If nothing is set for today, the last one stays up.
export async function currentQuestion() {
  const [q] = await sql(`select ${FIELDS} from questions where day <= $1 order by day desc limit 1`, [today()]);
  return q;
}

// Any day, including ones still to come. Only show these to the owner.
export async function questionOn(day) {
  const [q] = await sql(`select ${FIELDS} from questions where day = $1`, [day]);
  return q;
}

// A day that is already out.
export async function outQuestion(day) {
  return day <= today() ? questionOn(day) : undefined;
}

export async function myAnswer(person, question) {
  if (!person || !question) return undefined;
  const [mine] = await sql('select * from answers where person_id = $1 and question_day = $2', [person.id, question.day]);
  return mine;
}

export async function pastAnswers(person) {
  const rows = await sql(
    `select a.*, q.headline, q.prompt from answers a join questions q on q.day = a.question_day
     where a.person_id = $1 order by a.created_at desc`,
    [person.id],
  );
  return rows.map((r) => ({ ...showAnswer(r), headline: r.headline, prompt: r.prompt }));
}

// Every question, newest first, for the owner's list.
export const questionList = () => sql('select day, headline from questions order by day desc');
