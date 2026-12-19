'use client';

import { useState, type FormEvent } from 'react';
import { Link2 } from 'lucide-react';
import s from './home.module.css';

export function OpenInvitation() {
  const [invalid, setInvalid] = useState(false);
  function open(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      const link = new URL(String(new FormData(e.currentTarget).get('invitation') ?? '').trim(), location.origin);
      const match = /^\/e\/([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})(?:\/complete)?\/?$/i.exec(link.pathname);
      if (match && link.origin === location.origin) {
        window.location.assign('/e/' + match[1].toLowerCase());
        return;
      }
    } catch { /* Refuse incomplete or external links. */ }
    setInvalid(true);
  }
  return <form method="post" onSubmit={open} className={s.form}>
    <label htmlFor="invitation">Event link</label>
    <div className={s.row}>
      <div className={s.link}><Link2 size={19} aria-hidden />
        <input id="invitation" name="invitation" placeholder="Paste your event link" type="text"
          spellCheck={false} autoComplete="off" inputMode="url" aria-invalid={invalid}
          onChange={()=>setInvalid(false)} />
      </div>
      <button type="submit">Open event</button>
    </div>
    {invalid && <p role="alert">Please paste the full Team C event link from your organiser.</p>}
  </form>;
}
