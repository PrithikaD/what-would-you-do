import pg from 'pg';

// Keep calendar dates as plain 'YYYY-MM-DD' strings.
pg.types.setTypeParser(1082, (v) => v);

let pool;
let ready;

const SCHEMA = `
create table if not exists people (
  id bigserial primary key,
  name text not null,
  password text,
  is_owner boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists people_name on people (lower(name));
-- Sign-in is through Google now. Older password accounts keep their rows.
alter table people alter column password drop not null;
alter table people add column if not exists email text;
alter table people add column if not exists google_sub text;
create unique index if not exists people_google on people (google_sub);
create table if not exists questions (
  day date primary key,
  field text not null default '',
  headline text not null,
  prompt text not null,
  essay text not null default '',
  image bytea,
  image_type text,
  image_alt text not null default '',
  updated_at timestamptz not null default now()
);
create table if not exists answers (
  id bigserial primary key,
  person_id bigint not null references people(id) on delete cascade,
  question_day date not null references questions(day) on delete cascade,
  answered_on date not null,
  mode text not null,
  steps jsonb not null,
  grade jsonb,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  unique (person_id, question_day)
);
create table if not exists templates (
  id bigserial primary key,
  person_id bigint not null references people(id) on delete cascade,
  name text not null,
  questions jsonb not null,
  created_at timestamptz not null default now()
);
create table if not exists counts (
  day date not null,
  key text not null,
  n int not null default 0,
  primary key (day, key)
);
-- Supabase serves the public schema over its REST API. With RLS on and no policies,
-- that API sees nothing; this app connects as the table owner, so it isn't affected.
alter table people enable row level security;
alter table questions enable row level security;
alter table answers enable row level security;
alter table templates enable row level security;
alter table counts enable row level security;`;

const LOREM = [
  'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Integer nec odio praesent libero, sed cursus ante dapibus diam. Nulla quis sem at nibh elementum imperdiet, duis sagittis ipsum praesent mauris fusce nec tellus sed augue semper porta.',
  '> Mauris massa, vestibulum lacinia arcu eget nulla. ==Class aptent taciti sociosqu ad litora torquent== per conubia nostra, per inceptos himenaeos. Curabitur sodales ligula in libero, sed dignissim lacinia nunc.\n> — Source one',
  'Curabitur tortor, pellentesque nibh aenean quam. In scelerisque sem at dolor, maecenas mattis. Sed convallis tristique sem, proin ut ligula vel nunc egestas porttitor. Morbi lectus risus, iaculis vel, suscipit quis, luctus non, massa.',
  '> Fusce ac turpis quis ligula lacinia aliquet. Mauris ipsum, nulla metus metus, ullamcorper vel, tincidunt sed, euismod in, nibh. ==Quisque volutpat condimentum velit.==\n> — Source two',
  'Nam nec ante sed lacinia, urna non tincidunt mattis, tortor neque adipiscing diam, a cursus ipsum ante quis turpis. Nulla facilisi, ut fringilla, suspendisse potenti, nunc feugiat mi a tellus consequat imperdiet.',
].join('\n\n');

export function today() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: process.env.TIMEZONE || 'America/Chicago',
  }).format(new Date());
}

async function setUp() {
  const client = await pool.connect();
  try {
    // The lock stops two cold starts from creating the tables at once.
    await client.query('begin');
    await client.query('select pg_advisory_xact_lock(71993)');
    await client.query(SCHEMA);
    await client.query(
      `insert into questions (day, field, headline, prompt, essay, image_alt)
       select $1, $2, $3, $4, $5, $6 where not exists (select 1 from questions)`,
      [
        today(),
        'Media and news',
        'Rural America is losing its local news, county by county',
        'With no ads or paywall, what would you do?',
        LOREM,
        'Hand-drawn flowers around the words: today’s a great day to solve the world’s hardest problems',
      ],
    );
    await client.query('commit');
  } catch (err) {
    await client.query('rollback').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function sql(text, params = []) {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
  pool ??= new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 3 });
  ready ??= setUp().catch((err) => {
    ready = undefined;
    throw err;
  });
  await ready;
  return (await pool.query(text, params)).rows;
}

// Adds one to a daily counter and returns the new total.
export async function bump(key) {
  const [row] = await sql(
    `insert into counts (day, key, n) values ($1, $2, 1)
     on conflict (day, key) do update set n = counts.n + 1 returning n`,
    [today(), key],
  );
  return row.n;
}
