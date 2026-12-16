import { bump, sql, today } from '../lib/db.js';
import { checkGoogle, isOwnerEmail, sessionCookie, whoIs } from '../lib/auth.js';
import { GeminiError, askGemini } from '../lib/gemini.js';
import { SPARE_QUESTIONS, feedback, nextQuestion, somethingToGoOn } from '../lib/prompts.js';

class Problem extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const text = (value, max) => String(value ?? '').trim().slice(0, max);

function day(value) {
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(value || '') && !Number.isNaN(Date.parse(value));
  if (!ok) throw new Problem(400, 'That date isn’t valid.');
  return value;
}

function cleanSteps(steps) {
  if (!Array.isArray(steps) || !steps.length || steps.length > 30) {
    throw new Problem(400, 'Write an answer first.');
  }
  return steps.map((s) => ({
    q: text(s?.q, 500),
    a: text(s?.a, 6000),
    ...(s?.tool ? { tool: text(s.tool, 60) } : {}),
  }));
}

const FIELDS = `day, field, headline, prompt, essay, image_alt, image is not null as has_image,
  (extract(epoch from updated_at) * 1000)::bigint as version`;

const showQuestion = (q) =>
  q && {
    day: q.day,
    field: q.field,
    headline: q.headline,
    prompt: q.prompt,
    essay: q.essay,
    imageAlt: q.image_alt,
    image: q.has_image ? `/api/image?day=${q.day}&v=${q.version}` : 'sample.jpg',
  };

const showAnswer = (a) =>
  a && {
    id: a.id,
    day: a.question_day,
    answeredOn: a.answered_on,
    mode: a.mode,
    steps: a.steps,
    grade: a.grade,
  };

const showPerson = (p) => p && { id: p.id, name: p.name, isOwner: !!(p.is_owner || isOwnerEmail(p.email)) };

async function currentQuestion() {
  const [q] = await sql(
    `select ${FIELDS} from questions where day <= $1 order by day desc limit 1`,
    [today()],
  );
  return q;
}

// People can only work on questions that are already out.
async function openQuestion(value) {
  const [q] = await sql(`select ${FIELDS} from questions where day = $1 and day <= $2`, [day(value), today()]);
  if (!q) throw new Problem(404, 'That question isn’t there any more. Reload the page.');
  return q;
}

async function allowAi(person) {
  const mine = await bump(`ai:${person.id}`);
  if (mine > Number(process.env.AI_PER_PERSON || 60)) {
    throw new Problem(429, 'You’ve used today’s help from Gemini. It comes back tomorrow.');
  }
  if ((await bump('ai')) > Number(process.env.AI_TOTAL || 600)) {
    throw new Problem(429, 'Gemini has reached today’s limit for the site. It comes back tomorrow.');
  }
}

const needPerson = ({ person }) => {
  if (!person) throw new Problem(401, 'Sign in to do that.');
};
const needOwner = ({ person }) => {
  if (!person?.is_owner) throw new Problem(403, 'Only the owner can do that.');
};

const get = {
  // Public. A home-screen widget can read this too.
  async today({ person }) {
    const question = await currentQuestion();
    const [mine] = person && question
      ? await sql('select * from answers where person_id = $1 and question_day = $2', [person.id, question.day])
      : [];
    return {
      today: today(),
      question: showQuestion(question),
      me: showPerson(person),
      mine: showAnswer(mine),
      // Public by design: the browser needs it to show the Google button.
      googleClientId: process.env.GOOGLE_CLIENT_ID || null,
    };
  },

  // Public. Just what a home-screen widget (e.g. Scriptable) shows, with full URLs it can load.
  async widget() {
    const q = await currentQuestion();
    const site = (process.env.SITE_URL || 'https://what-would-you-do-prithikads-projects.vercel.app').replace(/\/+$/, '');
    if (!q) return { today: today(), question: null };
    return {
      today: today(),
      day: q.day,
      field: q.field,
      headline: q.headline,
      prompt: q.prompt,
      image: q.has_image ? `${site}/api/image?day=${q.day}&v=${q.version}` : `${site}/sample.jpg`,
      imageAlt: q.image_alt,
      url: `${site}/`,
    };
  },

  async image({ query, res }) {
    const [row] = await sql('select image, image_type from questions where day = $1', [day(query.get('day'))]);
    if (!row?.image) throw new Problem(404, 'No image for that day.');
    res.setHeader('content-type', row.image_type);
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('cache-control', 'public, max-age=31536000, immutable');
    res.statusCode = 200;
    res.end(row.image);
  },

  async past(ctx) {
    needPerson(ctx);
    const rows = await sql(
      `select a.*, q.headline, q.prompt from answers a join questions q on q.day = a.question_day
       where a.person_id = $1 order by a.created_at desc`,
      [ctx.person.id],
    );
    return {
      today: today(),
      answers: rows.map((r) => ({ ...showAnswer(r), headline: r.headline, prompt: r.prompt })),
    };
  },

  async others(ctx) {
    needPerson(ctx);
    const date = day(ctx.query.get('day'));
    const [mine] = await sql('select 1 from answers where person_id = $1 and question_day = $2', [ctx.person.id, date]);
    if (!mine && !ctx.person.is_owner) throw new Problem(403, 'Submit your answer to see what others said.');
    const rows = await sql(
      `select a.id, p.name, a.steps from answers a join people p on p.id = a.person_id
       where a.question_day = $1 and a.person_id <> $2 and not a.hidden
       order by a.created_at desc limit 100`,
      [date, ctx.person.id],
    );
    // Only the final answer is shared. The working stays private.
    return {
      answers: rows.map((r) => {
        const last = r.steps[r.steps.length - 1];
        return { id: r.id, name: r.name, answer: last.a, tool: last.tool };
      }),
    };
  },

  async templates(ctx) {
    needPerson(ctx);
    return {
      templates: await sql('select id, name, questions from templates where person_id = $1 order by id desc', [ctx.person.id]),
    };
  },

  async question(ctx) {
    needOwner(ctx);
    const [q] = await sql(`select ${FIELDS} from questions where day = $1`, [day(ctx.query.get('day'))]);
    return { question: showQuestion(q) || null };
  },

  // Every question, newest first, for the owner's list.
  async questions(ctx) {
    needOwner(ctx);
    return { questions: await sql('select day, headline from questions order by day desc') };
  },

  // One earlier day's page, with this person's answer to it.
  async day({ query, person }) {
    const [q] = await sql(`select ${FIELDS} from questions where day = $1 and day <= $2`, [day(query.get('day')), today()]);
    const [mine] = person && q
      ? await sql('select * from answers where person_id = $1 and question_day = $2', [person.id, q.day])
      : [];
    return { question: showQuestion(q) || null, mine: showAnswer(mine) || null };
  },
};

const post = {
  // The browser sends the ID token Google gave it. New people also send the name they picked.
  async google({ body, req, res, ip }) {
    const g = await checkGoogle(body.credential ?? '');
    if (!g) throw new Problem(401, 'Google didn’t confirm who you are. Try signing in again.');
    const [found] = await sql(
      'update people set email = $2 where google_sub = $1 returning id, name, email, is_owner',
      [g.sub, g.email],
    );
    if (found) {
      res.setHeader('set-cookie', sessionCookie(req, found.id));
      return { me: showPerson(found) };
    }
    // First time here: they have to choose the name that shows next to their answers.
    if (body.name === undefined) return { needName: true, suggestion: text(g.name, 40) };
    const name = text(body.name, 40);
    if (name.length < 2) throw new Problem(400, 'Pick a name with at least 2 characters.');
    if ((await bump(`signup:${ip}`)) > 30) throw new Problem(429, 'Too many new accounts from here today. Try again tomorrow.');
    const [person] = await sql(
      `insert into people (name, email, google_sub) values ($1, $2, $3)
       on conflict do nothing returning id, name, email, is_owner`,
      [name, g.email, g.sub],
    );
    if (!person) throw new Problem(409, 'That name is taken. Pick another.');
    res.setHeader('set-cookie', sessionCookie(req, person.id));
    return { me: showPerson(person) };
  },

  async signout({ req, res }) {
    res.setHeader('set-cookie', sessionCookie(req, null));
    return {};
  },

  async next(ctx) {
    needPerson(ctx);
    const question = await openQuestion(ctx.body.day);
    const steps = cleanSteps(ctx.body.steps);
    try {
      await allowAi(ctx.person);
      const reply = await askGemini(nextQuestion(question, steps));
      if (!text(reply.question, 400)) throw new Error('Gemini sent no question');
      return { question: text(reply.question, 400) };
    } catch (err) {
      console.error('next:', err.message);
      const asked = new Set(steps.map((s) => s.q));
      return { question: SPARE_QUESTIONS.find((q) => !asked.has(q)) || SPARE_QUESTIONS[0], spare: true };
    }
  },

  async stuck(ctx) {
    needPerson(ctx);
    const question = await openQuestion(ctx.body.day);
    const steps = cleanSteps(ctx.body.steps);
    await allowAi(ctx.person);
    const reply = await askGemini(somethingToGoOn(question, steps));
    return {
      items: (reply.items || []).slice(0, 3).map((i) => ({ name: text(i.name, 120), what: text(i.what, 400) })),
    };
  },

  async submit(ctx) {
    needPerson(ctx);
    const question = await openQuestion(ctx.body.day);
    const steps = cleanSteps(ctx.body.steps);
    if (!steps[steps.length - 1].a) throw new Problem(400, 'Write an answer first.');
    const mode = ['one', 'guided', 'own'].includes(ctx.body.mode) ? ctx.body.mode : 'one';
    const [row] = await sql(
      `insert into answers (person_id, question_day, answered_on, mode, steps) values ($1, $2, $3, $4, $5)
       on conflict (person_id, question_day) do nothing returning *`,
      [ctx.person.id, question.day, today(), mode, JSON.stringify(steps)],
    );
    if (!row) throw new Problem(409, 'You’ve already answered this one. Reload to see it.');
    return { mine: showAnswer(row) };
  },

  async grade(ctx) {
    needPerson(ctx);
    const [row] = await sql('select * from answers where id = $1 and person_id = $2', [
      Number(ctx.body.id) || 0,
      ctx.person.id,
    ]);
    if (!row) throw new Problem(404, 'That answer isn’t there any more.');
    if (row.grade) return { grade: row.grade };
    const question = await openQuestion(row.question_day);
    await allowAi(ctx.person);
    const reply = await askGemini(feedback(question, row.steps));
    const lines = (list, most) => (Array.isArray(list) ? list : []).map((l) => text(l, 900)).filter(Boolean).slice(0, most);
    const result = { feedback: lines(reply.feedback, 4), ideas: lines(reply.ideas, 4) };
    if (!result.feedback.length) throw new GeminiError('Gemini sent no feedback');
    await sql('update answers set grade = $1 where id = $2', [JSON.stringify(result), row.id]);
    return { grade: result };
  },

  async template(ctx) {
    needPerson(ctx);
    const questions = (Array.isArray(ctx.body.questions) ? ctx.body.questions : [])
      .map((q) => text(q, 300))
      .filter(Boolean)
      .slice(0, 12);
    if (!questions.length) throw new Problem(400, 'Add at least one question.');
    const [{ n }] = await sql('select count(*)::int as n from templates where person_id = $1', [ctx.person.id]);
    if (n >= 30) throw new Problem(400, 'You have 30 templates. Delete one first.');
    const [row] = await sql(
      'insert into templates (person_id, name, questions) values ($1, $2, $3) returning id, name, questions',
      [ctx.person.id, text(ctx.body.name, 60) || 'My template', JSON.stringify(questions)],
    );
    return { template: row };
  },

  async untemplate(ctx) {
    needPerson(ctx);
    await sql('delete from templates where id = $1 and person_id = $2', [Number(ctx.body.id) || 0, ctx.person.id]);
    return {};
  },

  async save(ctx) {
    needOwner(ctx);
    const { body } = ctx;
    const date = day(body.day);
    const headline = text(body.headline, 300);
    const prompt = text(body.prompt, 300);
    if (!headline || !prompt) throw new Problem(400, 'Add a problem and a question first.');
    let image = null;
    let type = null;
    if (body.image) {
      const [, mime, data] = /^data:([\w/+.-]+);base64,(.+)$/s.exec(body.image) || [];
      if (!IMAGE_TYPES.includes(mime)) throw new Problem(400, 'Use a JPEG, PNG, WebP or GIF.');
      image = Buffer.from(data, 'base64');
      type = mime;
    }
    const [row] = await sql(
      `insert into questions (day, field, headline, prompt, essay, image_alt, image, image_type)
       values ($1, $2, $3, $4, $5, $6, $7, $8)
       on conflict (day) do update set field = $2, headline = $3, prompt = $4, essay = $5, image_alt = $6,
         image = coalesce($7, questions.image), image_type = coalesce($8, questions.image_type), updated_at = now()
       returning ${FIELDS}`,
      [date, text(body.field, 80), headline, prompt, text(body.essay, 60000), text(body.imageAlt, 300), image, type],
    );
    return { question: showQuestion(row) };
  },

  async hide(ctx) {
    needOwner(ctx);
    await sql('update answers set hidden = true where id = $1', [Number(ctx.body.id) || 0]);
    return {};
  },
};

async function readBody(req) {
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString() || '{}');
}

export default async function handler(req, res) {
  const send = (status, data) => {
    res.statusCode = status;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('cache-control', 'no-store');
    res.end(JSON.stringify(data));
  };
  try {
    const url = new URL(req.url, 'http://localhost');
    const action = url.pathname.split('/').pop();
    const table = req.method === 'GET' ? get : req.method === 'POST' ? post : {};
    if (!Object.hasOwn(table, action)) throw new Problem(404, 'Nothing here.');
    // Asking for JSON keeps other sites from posting forms with someone's cookie.
    if (req.method === 'POST' && !/^application\/json/.test(req.headers['content-type'] || '')) {
      throw new Problem(415, 'Send JSON.');
    }
    const data = await table[action]({
      req,
      res,
      query: url.searchParams,
      body: req.method === 'POST' ? await readBody(req) : {},
      person: await whoIs(req),
      ip: String(req.headers['x-forwarded-for'] || 'local').split(',')[0].trim(),
    });
    if (!res.writableEnded) send(200, data);
  } catch (err) {
    if (err instanceof Problem) return send(err.status, { error: err.message });
    console.error(err);
    if (err instanceof GeminiError) return send(502, { error: 'Gemini didn’t answer. Try again in a minute.' });
    send(500, { error: 'Something broke on our side. Your writing is still here. Try again.' });
  }
}
