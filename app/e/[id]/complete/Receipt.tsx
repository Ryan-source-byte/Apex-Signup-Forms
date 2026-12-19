'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { DateTime } from 'luxon';
import { LoaderCircle } from 'lucide-react';
import { Answers } from '@/components/FormFields';
import { TeamMark } from '@/components/TeamMark';
import type { PublicEvent, Registration } from '@/lib/types';
import styles from '../invite.module.css';

export function MissingReceipt({ id }: { id: string }) {
  return <main className="status-page">
    <TeamMark/>
    <h1>Confirmation unavailable</h1>
    <p>Open the event link in the browser you used to submit. If you withdrew your response, your card has expired.</p>
    <p>Contact the organiser if you need help confirming your details.</p>
    <a href={'/e/' + id}>Back to event</a>
  </main>;
}

export function Receipt({ event, registration }: { event: PublicEvent; registration: Registration }) {
  const rsvp = event.form.kind === 'event';
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const stamp = DateTime.fromISO(registration.createdAt, { zone: event.timeZone, locale: 'en-AU' })
    .toFormat('d LLL yyyy · h:mm a');

  useEffect(() => {
    // Another tab or the organiser may have updated this RSVP.
    function sync() {
      if (!document.hidden && !dialog.current?.open) router.refresh();
    }
    function restored(e: PageTransitionEvent) {
      if (e.persisted) window.location.reload();
    }
    window.addEventListener('pageshow', restored);
    document.addEventListener('visibilitychange', sync);
    return () => {
      window.removeEventListener('pageshow', restored);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [router]);

  async function cancel() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 20_000);
    try {
      const res = await fetch('/e/' + event.id + '/complete/cancel', {
        method: 'POST', signal: controller.signal, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ registrationId: registration.id }),
      });
      if (res.status === 404) {
        window.location.replace('/e/' + event.id);
        return;
      }
      if (!res.ok || !(await res.json() as { ok?: boolean }).ok) throw new Error('Unconfirmed cancellation');
      try {
        sessionStorage.setItem('ct_cancelled_' + event.id, '1');
      } catch { /* A blocked notice must not prevent returning to the event. */ }
      window.location.replace('/e/' + event.id);
    } catch {
      setFailed(true);
      setBusy(false);
    } finally {
      window.clearTimeout(timer);
    }
  }

  return <section className={styles.receipt} aria-labelledby="receipt-title">
    <h2 id="receipt-title">{rsvp ? 'Your RSVP' : 'Your response'}</h2>
    <dl>
      <div><dt>Name</dt><dd>{registration.name}</dd></div>
      <div><dt>Phone</dt><dd>{registration.phone}</dd></div>
      <div><dt>Note</dt><dd>{registration.note || '—'}</dd></div>
      <div><dt>{rsvp ? 'Registered' : 'Submitted'}</dt><dd><time dateTime={registration.createdAt}>{stamp}</time></dd></div>
    </dl>
    <Answers config={event.form} response={registration.response}/>
    <button className={styles.cancel} onClick={() => { setFailed(false); dialog.current?.showModal(); }}>
      {rsvp ? 'Cancel RSVP' : 'Withdraw response'}
    </button>
    <p className={styles.hint}>Open the event link in this browser to view your card. For changes, contact the organiser. <a href="/privacy" target="_blank" rel="noopener noreferrer">Privacy notice</a></p>
    <dialog className={styles.dialog} ref={dialog} aria-labelledby="cancel-title"
      onCancel={e => { if (busy) e.preventDefault(); }}>
      <h2 id="cancel-title">{rsvp ? 'Cancel your RSVP?' : 'Withdraw your response?'}</h2>
      <p>{event.title}</p>
      <p>{!rsvp ? (event.status === 'open' ? 'You can submit again while this form is open.' : 'Submissions have closed. You won’t be able to submit again.') : event.status === 'open'
        ? 'You’ll be removed from the guest list. You can register again while RSVPs are open.'
        : 'Registration has closed. If you cancel, you won’t be able to register again.'}</p>
      {failed && <p role="alert" className={styles.error}>We couldn’t confirm the cancellation. Check your connection and refresh your card.</p>}
      <div>
        <button disabled={busy} onClick={() => dialog.current?.close()}>{rsvp ? 'Keep RSVP' : 'Keep response'}</button>
        <button disabled={busy} aria-busy={busy} onClick={cancel}>{busy ? <LoaderCircle className={styles.spin} aria-label="Withdrawing response" size={18}/> : rsvp ? 'Yes, cancel' : 'Withdraw'}</button>
      </div>
    </dialog>
  </section>;
}
