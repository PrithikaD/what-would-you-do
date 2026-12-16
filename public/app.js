{
  // ---------- small helpers ----------
  const $ = (s, el = document) => el.querySelector(s);
  const main = $('#main');
  // The short description in index.html, shown above the question to anyone signed out.
  const about = $('#about');

  // h('p', {class: 'quiet'}, 'text', child). Strings always become text, never HTML.
  const h = (tag, props = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k in el && k !== 'list') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    if (props.class) el.className = props.class;
    el.append(...kids.flat(9).filter((x) => x !== null && x !== undefined && x !== false));
    return el;
  };
  const svg = (cls, box, inner) => {
    const t = document.createElement('template');
    t.innerHTML = `<svg class="${cls}" viewBox="${box}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">${inner}</svg>`;
    return t.content.firstChild;
  };
  const arrow = () => svg('arrow', '0 0 22 34', '<path d="M11 2.5c.6 9-.4 18 .2 28"/><path d="M3.2 22.5c3 2.200 5.600 5 8 8.500 1.600-3.700 4-6.500 7.400-8.800"/>');
  const face = () => svg('face', '0 0 25 25', '<path d="M8.600 7.400v2.400M16.200 7.200v2.500"/><path d="M4.600 13.600c2.400 7 12.800 7.200 15.800-.3"/>');

  const star = () => svg('star', '0 0 26 26', '<path d="M13.2 2.8c1 2.400 1.900 4.700 2.900 7.100 2.500.1 5.100.2 7.600.5-1.900 1.700-3.900 3.300-5.800 4.900.6 2.500 1.200 4.900 1.800 7.400-2.200-1.400-4.300-2.800-6.500-4.100-2.100 1.400-4.300 2.700-6.400 4.100.7-2.500 1.300-4.900 2-7.400C6.900 13.700 4.900 12 3 10.400c2.500-.2 5.100-.3 7.600-.5.9-2.400 1.700-4.800 2.600-7.100z"/>');
  const keep = {
    get(key, fallback) {
      try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ }
    },
  };
  const longDate = (day, opts = { month: 'long', day: 'numeric', year: 'numeric' }) =>
    new Date(`${day}T12:00:00`).toLocaleDateString('en-US', opts);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const goTo = (el, block = 'start') => el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block });
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  // ---------- server ----------
  class ApiError extends Error {
    constructor(message, status) { super(message); this.status = status; }
  }
  async function send(method, action, data = {}) {
    if (window.wwydDemo) return window.wwydDemo(action, data);
    let res;
    try {
      res = method === 'GET'
        ? await fetch(`/api/${action}?${new URLSearchParams(data)}`)
        : await fetch(`/api/${action}`, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
    } catch {
      throw new ApiError('You’re offline. Your writing is saved here. Try again when you’re back.', 0);
    }
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(out.error || 'That didn’t work. Try again.', res.status);
    return out;
  }
  const get = (action, data) => send('GET', action, data);
  const post = (action, data) => send('POST', action, data);

  // Runs an action from a button: disables it, shows any error beside it.
  async function press(button, work) {
    const box = button.closest('[data-errors]') || button.parentElement;
    $(':scope > .error', box)?.remove();
    button.disabled = true;
    try {
      return await work();
    } catch (err) {
      if (!(err instanceof ApiError)) console.error(err);
      box.append(h('p', { class: 'error', role: 'alert' }, err instanceof ApiError ? err.message : 'That didn’t work. Try again.'));
    } finally {
      button.disabled = false;
    }
  }

  // ---------- state ----------
  let me = null;
  let today = null;
  let question = null;
  let mine = null;
  let draft = null;

  const draftKey = () => `wwyd:draft:${question.day}`;
  const saveDraft = () => keep.set(draftKey(), draft);

  function drawNav() {
    const here = (location.hash.slice(1) || 'today').replace(/^day\/.*/, 'past').replace(/^edit\/.*/, 'edit');
    const link = (id, label) => h('a', { href: `#${id}`, 'aria-current': here === id ? 'page' : null }, label);
    $('#nav').replaceChildren(
      link('past', 'History'),
      ...(me?.isOwner ? [link('edit', 'Edit')] : []),
    );
  }

  // ---------- signing in (Google) ----------
  let googleClientId = null;
  let googleReady = null;
  let onGoogle = () => {};
  // Loads Google's sign-in script once, the first time someone needs it.
  const loadGoogle = () => {
    if (!googleClientId) return Promise.reject(new ApiError('Google sign-in isn’t set up yet.'));
    return googleReady ??= new Promise((ok, fail) => document.head.append(h('script', {
      src: 'https://accounts.google.com/gsi/client', async: true,
      onload: () => {
        google.accounts.id.initialize({ client_id: googleClientId, callback: (r) => onGoogle(r.credential) });
        ok();
      },
      onerror: () => { googleReady = null; fail(new ApiError('Google sign-in didn’t load. Check your connection and try again.')); },
    })));
  };

  function signIn() {
    if (me) return Promise.resolve(true);
    const dialog = $('#dialog');
    return new Promise((done) => {
      const finish = (person) => { me = person; about.remove(); drawNav(); dialog.close(); };
      const oops = (box, err) => {
        $(':scope > .error', box)?.remove();
        box.append(h('p', { class: 'error', role: 'alert' }, err instanceof ApiError ? err.message : 'That didn’t work. Try again.'));
      };

      // Step 2, first time only: they must pick the name that shows next to their answers.
      const askName = (credential, suggestion) => {
        const name = h('input', { name: 'name', required: true, minLength: 2, maxLength: 40, value: suggestion || '', autocomplete: 'nickname' });
        const ok = h('button', { class: 'solid' }, 'Create account');
        dialog.replaceChildren(h('form', {
          'data-errors': true,
          onsubmit: (e) => {
            e.preventDefault();
            press(ok, async () => finish((await post('google', { credential, name: name.value })).me));
          },
        },
          h('h2', {}, 'One more thing'),
          h('p', { class: 'quiet' }, 'Pick a name. It shows next to your answers. Your email stays private.'),
          h('label', {}, 'Name', name),
          h('div', { class: 'row' }, ok)));
        name.focus();
        name.select();
      };

      // Step 1: the Google button.
      const spot = h('div', { class: 'google' });
      const box = h('div', { 'data-errors': true },
        h('h2', {}, 'Save your answers'),
        h('p', { class: 'quiet' }, 'Sign in with Google to keep your answers and history.'),
        spot);
      dialog.replaceChildren(box);
      onGoogle = async (credential) => {
        try {
          const out = await post('google', { credential });
          if (out.needName) askName(credential, out.suggestion); else finish(out.me);
        } catch (err) { oops(box, err); }
      };
      loadGoogle().then(
        () => google.accounts.id.renderButton(spot, { theme: 'outline', size: 'large', shape: 'rectangular', text: 'continue_with', width: 280 }),
        (err) => oops(box, err));

      dialog.onclose = () => done(!!me);
      dialog.showModal();
    });
  }

  // ---------- the essay ----------
  // Blank line: new paragraph. "> ": quotation, "> — Name": who said it.
  // ==words==: highlighted. [words](https://…): link.
  function inline(source) {
    const out = [];
    let last = 0;
    for (const m of source.matchAll(/==(.+?)==|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g)) {
      out.push(source.slice(last, m.index));
      out.push(m[1] ? h('mark', {}, m[1]) : h('a', { href: m[3], target: '_blank', rel: 'noopener' }, m[2]));
      last = m.index + m[0].length;
    }
    return [...out, source.slice(last)].filter(Boolean);
  }
  function essay(source) {
    let n = 0;
    const words = (lines) => h('p', { 'data-block': String(n++) }, inline(lines.join(' ')));
    return h('div', { class: 'essay' }, source.split(/\n\s*\n/).filter((b) => b.trim()).map((block) => {
      const quoted = block.trim().match(/^["“]([\s\S]+)["”]\s*[—–-]\s*([^\n"“”]+)$/);
      if (quoted) return h('blockquote', {}, words(quoted[1].trim().split('\n')), h('cite', {}, quoted[2].trim()));
      const lines = block.trim().split('\n');
      if (!lines.every((l) => l.startsWith('>'))) return words(lines);
      const said = lines.map((l) => l.replace(/^>\s?/, ''));
      const who = /^[—–-]\s+/.test(said.at(-1)) ? said.pop().replace(/^[—–-]\s+/, '') : null;
      return h('blockquote', {}, words(said), who && h('cite', {}, who));
    }));
  }

  // ---------- highlights and notes (kept on this device) ----------
  const notesKey = () => `wwyd:notes:${question.day}`;
  let notes = [];
  const saveNotes = () => { keep.set(notesKey(), notes); drawNotes(); };
  const pop = $('#pop');
  const closePop = () => { pop.hidden = true; pop.replaceChildren(); };

  function paint() {
    const area = $('.essay');
    area.querySelectorAll('mark.mine').forEach((m) => { m.replaceWith(...m.childNodes); });
    area.normalize();
    for (const note of notes) {
      const block = $(`[data-block="${note.block}"]`, area);
      if (!block) continue;
      const walk = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
      const hits = [];
      let at = 0;
      while (walk.nextNode()) {
        const node = walk.currentNode;
        const from = Math.max(note.start - at, 0);
        const to = Math.min(note.end - at, node.length);
        if (from < to) hits.push([node, from, to]);
        at += node.length;
      }
      for (const [node, from, to] of hits) {
        const range = document.createRange();
        range.setStart(node, from);
        range.setEnd(node, to);
        range.surroundContents(h('mark', {
          class: `mine${note.note ? ' noted' : ''}`, tabIndex: 0, role: 'button', 'aria-label': `Highlight: ${note.text}`,
          onclick: (e) => { e.stopPropagation(); openNote(note, e.currentTarget); },
          onkeydown: (e) => { if (e.key === 'Enter') openNote(note, e.currentTarget); },
        }));
      }
    }
  }
  function placePop(rect) {
    pop.hidden = false;
    const left = Math.min(Math.max(8, rect.left), innerWidth - pop.offsetWidth - 8);
    pop.style.left = `${left + scrollX}px`;
    pop.style.top = `${rect.bottom + scrollY + 8}px`;
  }
  function openNote(note, anchor) {
    const rect = anchor.getBoundingClientRect();
    const field = h('textarea', { value: note.note || '', 'aria-label': 'Note', placeholder: 'Your note' });
    pop.replaceChildren(h('form', {
      onsubmit: (e) => { e.preventDefault(); note.note = field.value.trim(); saveNotes(); paint(); closePop(); },
    }, field, h('div', { class: 'row' },
      h('button', {}, 'Save note'),
      h('button', { type: 'button', onclick: () => { notes = notes.filter((n) => n !== note); saveNotes(); paint(); closePop(); } }, 'Remove highlight'))));
    placePop(rect);
    field.focus({ preventScroll: true });
  }
  function picked() {
    const sel = getSelection();
    const area = $('.essay');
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
  let selecting;
  document.addEventListener('selectionchange', () => {
    clearTimeout(selecting);
    selecting = setTimeout(() => {
      if (pop.contains(document.activeElement)) return;
      const parts = picked();
      if (!parts.length) { if (!$('form', pop)) closePop(); return; }
      const rect = getSelection().getRangeAt(0).getBoundingClientRect();
      const add = () => {
        // A new highlight swallows any it overlaps, and keeps their notes.
        const fresh = parts.map((p) => {
          const under = notes.filter((n) => n.block === p.block && n.start < p.end && n.end > p.start);
          notes = notes.filter((n) => !under.includes(n));
          return { ...p, note: under.map((n) => n.note).filter(Boolean).join(' ') };
        });
        notes.push(...fresh);
        getSelection().removeAllRanges();
        saveNotes();
        paint();
        closePop();
        return fresh.at(-1);
      };
      pop.replaceChildren(
        h('button', { onmousedown: (e) => e.preventDefault(), onclick: add }, 'Highlight'),
        h('button', {
          onmousedown: (e) => e.preventDefault(),
          onclick: () => {
            const note = add();
            const at = [...document.querySelectorAll('mark.mine')].filter((m) => m.closest('[data-block]').dataset.block === note.block).at(-1);
            openNote(note, at);
          },
        }, 'Add a note'),
      );
      placePop(rect);
    }, 160);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePop(); });
  document.addEventListener('click', (e) => { if (e.target.isConnected && !pop.contains(e.target) && $('form', pop)) closePop(); });

  const notesBox = h('details', { class: 'quiet' });
  function drawNotes() {
    notesBox.hidden = !notes.length;
    notesBox.replaceChildren(
      h('summary', {}, `Your highlights (${notes.length})`),
      h('ul', {}, notes.map((n) => h('li', {}, h('mark', {}, n.text), n.note && ` ${n.note}`))),
    );
  }

  // ---------- answering ----------
  const FIRST = 'What’s the cause of the problem? Why?';
  const WHYS = 2; // how many plain "Why?" boxes follow before Gemini writes the questions
  const MOST = 10; // after this many boxes, move to the final answer

  const MODES = [
    ['one', 'Freestyle', 'You know what you’d do. Write it.'],
    ['guided', 'Our template', 'Answer one question at a time.'],
    ['own', 'Your template', 'Use questions you wrote.'],
  ];
  const steps = () => draft.work[draft.mode];
  const filled = () => steps().filter((s) => s.a.trim());

  function drawModes() {
    return h('div', { class: 'modes' }, MODES.map(([id, label, what]) =>
      h('button', { 'aria-pressed': String(draft.mode === id), 'data-mode': id, onclick: () => choose(id) },
        face(), h('b', {}, label))));
  }
  function choose(id) {
    draft.mode = id;
    if (id === 'one' && !draft.work.one.length) draft.work.one = [{ q: question.prompt, a: '', final: true }];
    if (id === 'guided' && !draft.work.guided.length) draft.work.guided = [{ q: FIRST, a: '' }];
    saveDraft();
    document.querySelectorAll('.modes button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === id)));
    drawWork(true);
  }

  // One steady, eased scroll that nothing else can interrupt or fight. Stops if they scroll themselves.
  let gliding = 0;
  function glide(el, then) {
    cancelAnimationFrame(gliding);
    const stuck = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--stuck')) || 0;
    const from = scrollY;
    const to = Math.max(0, Math.min(el.getBoundingClientRect().top + scrollY - stuck, document.documentElement.scrollHeight - innerHeight));
    const dist = to - from;
    if (calm || Math.abs(dist) < 2) { scrollTo({ top: to, behavior: 'instant' }); then?.(); return; }
    const ms = Math.min(1200, 550 + Math.abs(dist) * 0.45);
    const t0 = performance.now();
    const stop = () => { cancelAnimationFrame(gliding); removeEventListener('wheel', stop); removeEventListener('touchstart', stop); removeEventListener('keydown', stop); then?.(); then = null; };
    addEventListener('wheel', stop, { passive: true });
    addEventListener('touchstart', stop, { passive: true });
    addEventListener('keydown', stop);
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / ms);
      const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      scrollTo({ top: from + dist * e, behavior: 'instant' });
      if (p < 1) gliding = requestAnimationFrame(tick); else stop();
    };
    gliding = requestAnimationFrame(tick);
  }

  // Draws every box so far. Only the last one is "live".
  function drawWork(move) {
    const work = $('#work');
    if (!draft.mode) return work.replaceChildren();
    // Keep the box they just wrote in exactly the same spot while the page rebuilds, so nothing jumps.
    const held = move && [...work.querySelectorAll('.step textarea')].at(-1);
    const heldId = held?.id;
    const heldTop = held?.getBoundingClientRect().top;
    if (draft.mode === 'own' && !steps().length) {
      drawBuilder(work);
    } else {
      const all = steps();
      work.replaceChildren(...all.map((s, i) => drawStep(s, i, i === all.length - 1)));
    }
    if (move) {
      const again = heldId && document.getElementById(heldId);
      // Size every box now, before anything is measured, so nothing grows a frame later.
      if (!CSS.supports('field-sizing', 'content')) work.querySelectorAll('.step textarea').forEach((t) => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 2}px`; });
      if (again) scrollTo({ top: scrollY + again.getBoundingClientRect().top - heldTop, behavior: 'instant' });
      const last = work.lastElementChild;
      if (!calm) last.classList.add('enter');
      $('textarea, input, button', last)?.focus({ preventScroll: true });
      // The arrow under the box they just finished waits until the glide is over.
      const before = last.previousElementSibling?.querySelector(':scope > .arrow');
      before?.classList.add('wait');
      glide(last, () => before?.classList.remove('wait'));
    }
  }

  function drawStep(step, i, live) {
    const field = h('textarea', {
      value: step.a, id: `box-${i}`, maxLength: 6000, 'aria-label': step.q,
      oninput: () => { step.a = field.value; saveDraft(); refresh(); grow(); showHow(); },
    });
    // Grows with the writing where the browser can't do it alone.
    const grow = () => {
      if (CSS.supports('field-sizing', 'content')) return;
      field.style.height = 'auto';
      field.style.height = `${field.scrollHeight + 2}px`;
    };
    requestAnimationFrame(grow);
    const how = h('p', { class: 'quiet how' });
    const tools = h('select', {
      'aria-label': 'Toolkit',
      onchange: () => { step.tool = tools.value || undefined; saveDraft(); showHow(); },
    }, h('option', { value: '' }, 'Toolkit'), window.TOOLKIT.map((t) => h('option', { value: t.name }, t.name)));
    tools.value = step.tool || '';
    // The hint sits inside the empty box and gives way as soon as they type.
    const showHow = () => {
      const tip = window.TOOLKIT.find((t) => t.name === step.tool)?.how || '';
      field.placeholder = tip;
      how.textContent = '';
    };
    showHow();

    const given = h('div', {});
    const showGiven = () => given.replaceChildren(...(step.given ? [
      h('ul', { class: 'given' }, step.given.map((g) => h('li', {}, g.name, h('p', { class: 'quiet' }, g.what)))),
      h('p', { class: 'quiet' }, 'These come from Gemini. Check anything you plan to rely on.')] : []));
    showGiven();

    const go = h('div', { class: 'go', 'data-errors': true });
    const main = step.final
      ? h('button', { class: 'finish', onclick: () => press(main, submit) }, 'I finished →')
      : h('button', { class: 'next', onclick: () => press(main, advance) }, 'Next question', arrow());
    const refresh = () => { main.disabled = !step.a.trim(); if (early) early.hidden = !filled().length; };
    const early = !step.final && draft.mode === 'guided' && i > 0
      ? h('button', { onclick: finish }, 'I’m ready to answer') : null;
    const stuck = draft.mode === 'guided' && live
      ? h('button', { onclick: () => press(stuck, async () => {
        if (!(await signIn())) return;
        stuck.textContent = 'Looking…';
        try { step.given = (await post('stuck', { day: question.day, steps: steps() })).items; } finally { stuck.textContent = 'I’m stuck'; }
        saveDraft();
        showGiven();
      }) }, 'I’m stuck') : null;

    if (live) {
      drawNotes();
      if (!step.final) go.append(main, ...(early ? [early] : []));
      refresh();
    }
    return h('section', { class: `step${live ? '' : ' done'}` },
      step.q !== question.prompt && h('h3', {}, h('label', { htmlFor: field.id }, step.q)),
      step.final && steps().length > 1 && h('p', { class: 'quiet', style: 'text-align:center;margin:-8px 0 14px' }, 'An idea, a problem you noticed or an insight all count.'),
      field,
      h('div', { class: 'under', 'data-errors': true }, tools,
        h('div', { class: 'row', 'data-errors': true }, stuck, live && step.final && main)),
      how, given, live && notesBox,
      live ? (step.final ? null : go) : arrow());
  }

  async function advance() {
    if (draft.mode === 'own') {
      const q = draft.template.questions[steps().length];
      if (!q) return finish();
      steps().push({ q, a: '' });
    } else {
      const n = steps().length;
      if (n >= MOST) return finish();
      if (n <= WHYS) steps().push({ q: 'Why?', a: '' });
      else {
        if (!(await signIn())) return;
        const button = $('#work .next');
        button.firstChild.textContent = 'Reading what you wrote…';
        try {
          steps().push({ q: (await post('next', { day: question.day, steps: filled() })).question, a: '' });
        } finally {
          button.firstChild.textContent = 'Next question';
        }
      }
    }
    saveDraft();
    drawWork(true);
  }
  function finish() {
    draft.work[draft.mode] = filled();
    steps().push({ q: question.prompt, a: '', final: true });
    saveDraft();
    drawWork(true);
  }
  async function submit() {
    if (!(await signIn())) return;
    ({ mine } = await post('submit', { day: question.day, mode: draft.mode, steps: filled() }));
    draft = { mode: null, work: { one: [], guided: [], own: [] } };
    saveDraft();
    drawAnswering();
    goTo($('.after'));
  }

  // ---------- your template ----------
  async function drawBuilder(work) {
    const box = h('section', { class: 'builder' }, h('h3', {}, 'Your questions'));
    work.replaceChildren(box);
    const saved = h('ul', { class: 'saved' });
    const use = (t) => {
      draft.template = t;
      draft.work.own = [{ q: t.questions[0], a: '' }];
      saveDraft();
      drawWork(true);
    };
    const list = h('ol', {});
    const line = (value = '') => h('li', {}, h('input', { value, maxLength: 300, 'aria-label': 'Question', placeholder: 'What would you ask yourself?' }),
      h('button', { type: 'button', onclick: (e) => e.currentTarget.parentElement.remove() }, 'Remove'));
    list.append(line('What’s strange about this?'), line());
    const name = h('input', { maxLength: 60, placeholder: 'My template' });
    const start = h('button', { class: 'solid', onclick: () => press(start, async () => {
      const questions = [...list.querySelectorAll('input')].map((i) => i.value.trim()).filter(Boolean);
      if (!questions.length) throw new ApiError('Add at least one question.');
      if (!(await signIn())) return;
      use((await post('template', { name: name.value, questions })).template);
    }) }, 'Save and start');
    box.append(
      h('p', { class: 'quiet' }, 'You’ll see them one at a time, then write your answer.'),
      saved, list,
      h('div', { class: 'row' }, h('button', { onclick: () => { list.append(line()); $('input', list.lastChild).focus(); } }, 'Add a question')),
      h('label', {}, 'Name this template', name),
      h('div', { class: 'row', 'data-errors': true }, start));
    if (!me) return;
    const { templates } = await get('templates').catch(() => ({ templates: [] }));
    saved.replaceChildren(...templates.map((t) => {
      const li = h('li', { 'data-errors': true },
        h('button', { onclick: () => use(t) }, t.name),
        h('button', { class: 'quiet', onclick: (e) => press(e.currentTarget, async () => { await post('untemplate', { id: t.id }); li.remove(); }) }, 'Delete'));
      return li;
    }));
  }

  // ---------- feedback ----------
  function drawGrade(grade, close) {
    return h('div', { class: 'grade' },
      h('h3', {}, 'Feedback:'),
      h('div', { class: 'feedback' }, (grade.feedback || []).map((p) => h('p', {}, p))),
      grade.ideas?.length && h('div', { class: 'ideas' },
        h('p', { class: 'push' }, 'Some ways to take it further:'),
        h('ul', {}, grade.ideas.map((idea) => h('li', {}, idea)))),
      close && h('div', { class: 'row' }, h('button', { class: 'quiet', onclick: close }, 'Close feedback')));
  }
  const wow = () => svg('face', '0 0 25 25', '<path d="M8.600 7.400v2.400M16.200 7.200v2.500"/><ellipse cx="12.5" cy="16.6" rx="2.6" ry="3.1"/>');
  const tongue = () => svg('face', '0 0 25 25', '<path d="M8.600 7.400v2.400M16.200 7.200v2.500"/><path d="M4.600 14.400c4.600 1.500 10.600 1.400 15.600-.4"/><path d="M11.200 15.300c-.3 3.200 4.200 3.700 4.400.3"/>');
  function gradeButton(answer, into, drawn) {
    const word = 'Get feedback';
    const label = h('span', {}, word);
    const close = () => { into.replaceChildren(); button.hidden = false; button.focus(); };
    const show = () => {
      into.replaceChildren(drawGrade(answer.grade, drawn && close));
      if (drawn) button.hidden = true; else button.remove();
    };
    const button = h('button', { class: drawn ? 'plain' : 'solid', onclick: () => press(button, async () => {
      if (!answer.grade) {
        label.textContent = 'Reading your answer…';
        try { answer.grade = (await post('grade', { id: answer.id })).grade; } finally { label.textContent = word; }
      }
      show();
    }) }, drawn && wow(), label);
    button.show = show;
    return button;
  }

  function drawAfter() {
    const gradeBox = h('div', {});
    const feedback = gradeButton(mine, gradeBox, true);
    if (mine.grade) feedback.show();
    const othersBox = h('div', {});
    const others = h('button', { class: 'plain', onclick: () => press(others, async () => {
      const { answers } = await get('others', { day: question.day });
      othersBox.replaceChildren(h('div', { class: 'others' },
        h('h3', {}, 'What others would do'),
        answers.length
          ? h('ul', {}, answers.map((a) => h('li', {},
            h('p', { class: 'said' }, a.answer),
            h('p', { class: 'quiet' }, a.tool ? `${a.name}, using ${a.tool.toLowerCase()}` : a.name),
            me.isOwner && h('button', { class: 'quiet', onclick: (e) => {
              const li = e.currentTarget.closest('li');
              press(e.currentTarget, async () => { await post('hide', { id: a.id }); li.remove(); });
            } }, 'Hide from everyone'))))
          : h('p', { class: 'quiet' }, 'You’re the first to answer today. Come back later to read the rest.'),
        h('div', { class: 'row' }, h('button', { class: 'quiet', onclick: () => { othersBox.replaceChildren(); others.hidden = false; others.focus(); } }, 'Close others’ answers'))));
      others.hidden = true;
      goTo(othersBox);
    }) }, tongue(), 'See what others did');
    drawNotes();
    return h('section', { class: 'after' },
      mine.steps.length > 1 && h('div', { class: 'flow' }, mine.steps.slice(0, -1).map((s) => h('div', { class: 'qa' },
        h('p', { class: 'quiet' }, s.q), h('p', { class: 'said' }, s.a), s.tool && h('p', { class: 'quiet' }, `Toolkit: ${s.tool}`)))),
      h('h3', {}, 'What would you do:'),
      h('p', { class: 'said' }, mine.steps.at(-1).a),
      notesBox,
      h('div', { class: 'stack', 'data-errors': true }, feedback, others),
      gradeBox, othersBox);
  }

  function drawAnswering() {
    const area = $('#answering');
    if (mine) return area.replaceChildren(drawAfter());
    area.replaceChildren(drawModes(), h('div', { id: 'work' }));
    drawWork(false);
  }

  // ---------- pages ----------
  const load = async () => {
    const data = await get('today');
    ({ today, question, me, mine, googleClientId } = data);
    drawNav();
  };

  async function todayPage(day) {
    await load();
    const past = day && day !== today;
    if (past) ({ question, mine } = await get('day', { day }));
    if (!question) return main.replaceChildren(...(me ? [] : [about]), h('p', { class: 'date' }, past ? 'There’s no question saved for that day.' : 'No question yet. Check back soon.'));
    draft = keep.get(draftKey(), null) || { mode: null, work: { one: [], guided: [], own: [] } };
    notes = keep.get(notesKey(), []);
    const said = question.prompt.match(/^(.*)\b(you)\b(.*)$/is);
    const prompt = h('h2', { class: 'prompt' }, h('span', {}, said ? [said[1], h('em', {}, said[2]), said[3]] : question.prompt));
    main.replaceChildren(
      ...(me ? [] : [about]),
      h('p', { class: 'date' }, question.field && star(), question.field || '', past && `${question.field ? ' · ' : ''}${longDate(question.day)}`),
      h('h1', {}, question.headline),
      prompt,
      
      h('figure', {}, h('img', { src: question.image, alt: question.imageAlt })),
      essay(question.essay),
      h('div', { id: 'answering' }));
    new ResizeObserver(() => document.documentElement.style.setProperty('--stuck', `${prompt.offsetHeight}px`)).observe(prompt);
    paint();
    drawAnswering();
  }

  function drawGrid(answers, now) {
    const byDay = new Map(answers.map((a) => [a.answeredOn, a]));
    const iso = (d) => d.toISOString().slice(0, 10);
    const end = new Date(`${now}T00:00:00Z`);
    const at = new Date(end);
    at.setUTCDate(at.getUTCDate() - 52 * 7 - at.getUTCDay());
    const cells = [];
    let month = -1;
    for (; at <= end; at.setUTCDate(at.getUTCDate() + 1)) {
      if (at.getUTCDay() === 0) {
        const m = at.getUTCMonth();
        const first = cells.length === 0;
        cells.push(h('b', {}, m !== month && !first ? at.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }) : ''));
        month = m;
      }
      const a = byDay.get(iso(at));
      cells.push(h('i', {
        title: `${longDate(iso(at))}: ${a ? 'answered' : 'no answer'}`,
        style: a ? 'background:#2f9b46' : '',
      }));
    }
    return h('div', { class: 'grid', role: 'img', 'aria-label': `${plural(answers.length, 'answer')} in your history` }, h('div', {}, cells));
  }
  function streak(answers, now) {
    const days = new Set(answers.map((a) => a.answeredOn));
    const at = new Date(`${now}T00:00:00Z`);
    const key = () => at.toISOString().slice(0, 10);
    const back = () => at.setUTCDate(at.getUTCDate() - 1);
    if (!days.has(key())) back();
    let n = 0;
    while (days.has(key())) { n += 1; back(); }
    return n;
  }

  async function pastPage() {
    await load();
    if (!me) {
      const button = h('button', { class: 'solid', onclick: async () => { if (await signIn()) route(); } }, 'Sign in');
      return main.replaceChildren(h('div', { class: 'past' }, h('h1', {}, 'History', star()),
        h('p', { style: 'margin:14px 0 20px' }, 'Sign in to see what you’ve written and how often.'), button));
    }
    const { answers, today: now } = await get('past');
    main.replaceChildren(h('div', { class: 'past' },
      h('h1', {}, `Hey ${me.name}, here’s what you did`, star()),
      !answers.length && h('p', { class: 'quiet', style: 'margin-top:8px' }, 'Nothing here yet. Your first answer will fill today’s square.'),
      drawGrid(answers, now),
      h('div', { class: 'entries' }, answers.map((a) => h('a', { class: 'entry', href: `#day/${a.day}` },
        h('span', {}, a.headline), h('span', { class: 'quiet' }, longDate(a.answeredOn))))),
      h('div', { class: 'row', style: 'margin-top:40px' },
        !window.wwydDemo && h('button', { class: 'quiet', onclick: async () => { await post('signout'); me = null; location.hash = 'today'; } }, 'Sign out'))));
    const grid = $('.grid');
    grid.scrollLeft = grid.scrollWidth;
  }

  // Shrinks a chosen picture so it uploads quickly.
  async function shrink(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = h('canvas', { width: Math.round(img.naturalWidth * scale), height: Math.round(img.naturalHeight * scale) });
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.84);
    } catch {
      throw new ApiError('That picture didn’t open. Try a JPEG or PNG.');
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  // Only the owner (the Google account in OWNER_EMAIL) gets past this.
  async function ownerOnly() {
    await load();
    if (!me) { if (!(await signIn())) { location.hash = 'today'; return false; } }
    if (!me.isOwner) {
      main.replaceChildren(h('div', { class: 'past' }, h('h1', {}, 'Edit the question'),
        h('p', { style: 'margin:14px 0 8px' }, `Only the site owner can edit questions. You’re signed in as ${me.name}.`)));
      return false;
    }
    return true;
  }

  // Every question written so far, newest first. Each one opens to edit.
  async function editList() {
    if (!(await ownerOnly())) return;
    const { questions } = await get('questions');
    const next = new Date(`${today}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    const date = h('input', { type: 'date', value: next.toISOString().slice(0, 10), 'aria-label': 'Day' });
    const when = (d) => `${longDate(d)}${d > today ? ', coming up' : d === today ? ', today' : ''}`;
    main.replaceChildren(h('div', { class: 'past' },
      h('h1', {}, 'Your questions'),
      h('div', { class: 'row pick' }, date,
        h('button', { onclick: () => { if (date.value) location.hash = `edit/${date.value}`; } }, 'Write or edit this day')),
      h('div', { class: 'entries' }, questions.map((q) => h('a', { class: 'entry', href: `#edit/${q.day}` },
        h('span', {}, q.headline), h('span', { class: 'quiet' }, when(q.day)))))));
  }

  async function editPage(pick) {
    if (!(await ownerOnly())) return;
    const { question: q } = await get('question', { day: pick });
    let image = null;
    const field = h('input', { value: q?.field || '', placeholder: 'Media and news' });
    const date = h('input', { type: 'date', value: pick, onchange: () => { if (date.value) location.hash = `edit/${date.value}`; } });
    const headline = h('textarea', { class: 'big', 'aria-label': 'Problem', value: q?.headline || '', placeholder: 'What’s going wrong?', rows: 2 });
    const prompt = h('textarea', { class: 'ask', 'aria-label': 'Question', value: q?.prompt || '', placeholder: 'With no ___, what would you do?', rows: 1 });
    const words = h('textarea', { class: 'words', 'aria-label': 'Essay', value: q?.essay || '', placeholder: 'Who, what, when, where and why' });
    const img = h('img', { src: q?.image || 'sample.jpg', alt: '' });
    const file = h('input', { type: 'file', id: 'file', accept: 'image/*', onchange: () => file.files[0] && press(save, async () => { image = await shrink(file.files[0]); img.src = image; }) });
    const heart = () => svg('face', '0 0 25 25', '<path d="M12.600 20.800c-3-2.400-8.200-5.900-8.600-10.300-.3-3.100 2-5.200 4.500-5 1.900.1 3.200 1.500 4 3.200.9-1.900 2.400-3.300 4.400-3.300 2.500 0 4.400 2.300 3.900 5.200-.7 4.200-5.300 7.300-8.200 10.200z"/>');
    const save = h('button', { class: 'plain', onclick: () => press(save, async () => {
      await post('save', { day: pick, field: field.value, headline: headline.value, prompt: prompt.value, essay: words.value, imageAlt: image ? '' : q?.imageAlt || '', image }); // a new picture drops the old one's description
      said.textContent = pick > today ? `Saved for ${longDate(pick, { month: 'long', day: 'numeric' })}.` : 'Saved.';
    }) }, heart(), 'Save');
    const said = h('span', { class: 'quiet', role: 'status' });
    main.replaceChildren(h('div', { class: 'edit', oninput: () => { said.textContent = 'Not saved yet'; } },
      h('p', {}, h('a', { href: '#edit' }, 'All your questions')),
      h('div', { class: 'pair' }, h('label', {}, h('span', {}, 'Field'), field), h('label', {}, h('span', {}, 'Goes live on'), date)),
      h('label', {}, headline),
      h('label', {}, prompt),
      h('figure', {}, img),
      h('div', { class: 'row' }, file, h('label', { class: 'file', htmlFor: 'file' }, 'Change picture')),
      h('label', {}, words),
      h('div', { class: 'row bar', 'data-errors': true }, save, said)));
  }

  async function route() {
    closePop();
    drawNav();
    const [name, arg] = location.hash.slice(1).split('/');
    const page = { past: pastPage, edit: () => (arg ? editPage(arg) : editList()), day: () => todayPage(arg) }[name] || (() => todayPage());
    try {
      await page();
    } catch (err) {
      console.error(err);
      main.replaceChildren(h('p', { class: 'date' }, err instanceof ApiError ? err.message : 'The page didn’t load.'),
        h('p', { style: 'text-align:center' }, h('button', { onclick: route }, 'Try again')));
    }
  }
  addEventListener('hashchange', () => { scrollTo(0, 0); route(); });
  route();
}
