'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Check, CircleAlert, Clock3, LoaderCircle, LockKeyhole } from 'lucide-react';
import { Availability, Questions, submission } from '@/components/FormFields';
import { parseResponse } from '@/lib/forms';
import type { TeamEvent, FormResponse, FormConfig } from '@/lib/types';
import styles from './invite.module.css';

type Props = {
  eventId: string; status: TeamEvent['status']; deadline: string; serverTime: number;
  phoneRegion: string; config: FormConfig;
};

export default function Signup({ eventId, status, deadline, serverTime, phoneRegion, config }: Props) {
  const [response,setResponse] = useState<FormResponse>({});
  const event = config.kind === 'event';
  const [state, setState] = useState<TeamEvent['status']>(status);
  const [cancelled, setCancelled] = useState(false);
  useEffect(() => {
    const key = 'ct_cancelled_' + eventId;
    try {
      if (sessionStorage.getItem(key)) {
        setCancelled(true);
        sessionStorage.removeItem(key);
      }
    } catch { /* The confirmation notice is optional when storage is disabled. */ }
  }, [eventId]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const result = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state !== 'open') { result.current?.focus({ preventScroll: true }); return; }
    let timer: number;
    const t0 = Date.now();
    function tick() {
      const remaining = Date.parse(deadline) - serverTime - (Date.now() - t0);
      if (remaining <= 0) setState('expired');
      else timer = window.setTimeout(tick, Math.min(remaining, 2_000_000_000));
    }
    tick();
    return () => clearTimeout(timer);
  }, [state, deadline, serverTime]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    const name = String(data.get('name') || '').trim();
    const phone = String(data.get('phone') || '').trim();
    const note = String(data.get('note') || '').trim();
    if (!name || !phone) {
      e.currentTarget.querySelector<HTMLInputElement>(!name ? '[name=name]' : '[name=phone]')?.focus();
      return setError(!name ? 'Please enter your name.' : 'Please enter your mobile number.');
    }
    let details: FormResponse;
    try {
      details = parseResponse(config, submission(response));
    } catch (error) {
      return setError((error as Error).message);
    }
    setBusy(true);
    setError('');
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 20_000);
    try {
      const res = await fetch('/api/events/' + eventId + '/register', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, phone, note, response: details }), signal: controller.signal,
      });
      const body = await res.json() as { ok?: boolean; code?: string; error?: string };
      if (res.ok && body.ok) {
        window.location.replace('/e/' + eventId + '/complete');
        return;
      }
      if (body.code === 'expired' || /deadline has passed|has expired/i.test(body.error ?? '')) setState('expired');
      else if (body.code === 'closed' || /form has been closed|registration is closed|submissions closed/i.test(body.error ?? '')) setState('closed');
      else setError(body.error || 'Couldn’t submit your details. Please try again.');
    } catch {
      setError('We couldn’t confirm your submission. Check your connection and reopen the event link before trying again.');
    } finally {
      window.clearTimeout(timeout);
    }
    setBusy(false);
  }

  const region = new Intl.DisplayNames(['en-AU'], { type: 'region' }).of(phoneRegion);

  if (state !== 'open') return (
    <div className={styles.result} role="status" tabIndex={-1} ref={result}>
      {cancelled && <p>{event ? 'Your RSVP has been cancelled.' : 'Response withdrawn.'}</p>}
      <span>{state === 'expired' ? <Clock3/> : <LockKeyhole/>}</span>
      <h2>{!event ? 'Submissions closed' : state === 'expired' ? 'The RSVP deadline has passed' : 'Registration is closed'}</h2>
      {event && <p>This event is no longer accepting RSVPs.</p>}
    </div>
  );
  return (
    <form noValidate method="post" className={styles.form} onSubmit={submit} aria-busy={busy}>
      {config.schedule && <Availability schedule={config.schedule} value={response} change={setResponse}/>}
      <div className={styles.person}>
      <h2>Your details</h2>
      {cancelled && <p role="status" className={styles.cancelled}><Check size={17}/>{event ? 'RSVP cancelled. You can register again below.' : 'Response withdrawn. You can submit again.'}</p>}
      <label><span>Name</span><input aria-label="Name" name="name" required autoComplete="name" maxLength={50} placeholder="Your full name" disabled={busy}/></label>
      <label><span>Phone</span><input aria-label="Mobile number" name="phone" required autoComplete="tel" type="tel" inputMode="tel" maxLength={32} placeholder="Your mobile number" disabled={busy} aria-describedby="phone-hint"/></label>
      <p id="phone-hint" className={styles.hint}>Outside {region}? Include your country code.</p>
      <Questions config={config} value={response} change={setResponse}/>
      <label className={styles.note}><span>Note</span>
        <textarea name="note" aria-label="Note (optional)" maxLength={500} rows={2}
          placeholder="Optional details" disabled={busy} />
      </label>
      {error && <p role="alert" className={styles.error}><CircleAlert size={17}/>{error}</p>}
      <button className={styles.submit} disabled={busy}>{busy ? 'Submitting…' : !event ? config.schedule ? 'Submit availability' : 'Submit form' : cancelled ? 'Register again' : 'Confirm RSVP'}{busy && <LoaderCircle className={styles.spin} aria-hidden/>}</button>
      <p className={styles.privacy}><LockKeyhole aria-hidden/>Submit only for yourself. You can view your response in this browser. <a href="/privacy" target="_blank" rel="noopener noreferrer">Privacy notice</a></p>
      </div>
    </form>
  );
}
