'use client';
// The owner's editor. It looks like the page it makes.
import { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { longDate } from '../lib/dates';
import { ApiError, Oops, post, useAction } from './browser';
import { Heart } from './drawings';

// Shrinks a chosen picture so it uploads quickly.
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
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

export function PickDay({ first }) {
  const router = useRouter();
  const [day, setDay] = useState(first);
  return (
    <div className="row pick">
      <input type="date" value={day} aria-label="Day" onChange={(e) => setDay(e.target.value)} />
      <button onClick={() => { if (day) router.push(`/edit/${day}`); }}>Write or edit this day</button>
    </div>
  );
}

export function Editor({ day, today, question: q }) {
  const router = useRouter();
  const { busy, error, run } = useAction();
  const [form, setForm] = useState({ field: q?.field || '', headline: q?.headline || '', prompt: q?.prompt || '', essay: q?.essay || '' });
  const [image, setImage] = useState(null);
  const [said, setSaid] = useState('');
  const file = useRef(null);
  const bind = (name) => ({ value: form[name], onChange: (e) => setForm({ ...form, [name]: e.target.value }) });

  const save = async () => {
    // A new picture drops the old one's description.
    await post('save', { day, ...form, imageAlt: image ? '' : q?.imageAlt || '', image });
    setSaid(day > today ? `Saved for ${longDate(day, { month: 'long', day: 'numeric' })}.` : 'Saved.');
    router.refresh();
  };

  return (
    <div className="edit" onInput={() => setSaid('Not saved yet')}>
      <p><Link href="/edit">All your questions</Link></p>
      <div className="pair">
        <label><span>Field</span><input {...bind('field')} placeholder="Media and news" /></label>
        <label><span>Goes live on</span><input type="date" defaultValue={day} onChange={(e) => { if (e.target.value) router.push(`/edit/${e.target.value}`); }} /></label>
      </div>
      <label><textarea className="big" aria-label="Problem" {...bind('headline')} placeholder="What’s going wrong?" rows={2} /></label>
      <label><textarea className="ask" aria-label="Question" {...bind('prompt')} placeholder="With no ___, what would you do?" rows={1} /></label>
      <figure><img src={image || q?.image || '/sample.jpg'} alt="" /></figure>
      <div className="row">
        <input ref={file} type="file" id="file" accept="image/*" onChange={() => { const picked = file.current.files[0]; if (picked) run(async () => setImage(await shrink(picked))); }} />
        <label className="file" htmlFor="file">Change picture</label>
      </div>
      <label><textarea className="words" aria-label="Essay" {...bind('essay')} placeholder="Who, what, when, where and why" /></label>
      <div className="row bar">
        <button className="plain" disabled={busy} onClick={() => run(save)}><Heart />Save</button>
        <span className="quiet" role="status">{said}</span>
        <Oops error={error} />
      </div>
    </div>
  );
}
