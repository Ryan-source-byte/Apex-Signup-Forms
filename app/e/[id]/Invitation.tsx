'use client';

import { useEffect } from 'react';
import { DateTime } from 'luxon';
import { CircleCheck, AlarmClock, CalendarDays, ClipboardList, MapPin } from 'lucide-react';
import { TeamMark } from '@/components/TeamMark';
import { dayLabel } from '@/lib/forms';
import type { PublicEvent, Registration } from '@/lib/types';
import Signup from './Signup';
import { Receipt } from './complete/Receipt';
import styles from './invite.module.css';

export default function Invitation({ event, serverTime, registration }: {
  event: PublicEvent; serverTime: number; registration?: Registration;
}) {
  const { schedule, kind } = event.form;
  const isEvent = kind === 'event';
  const dinner = /\b(dinner|lunch|bbq|banquet|barbecue)\b/i.test(event.title);
  const date = (at: string) => DateTime.fromISO(at, { zone: event.timeZone, locale: 'en-AU' });
  const start = date(event.startsAt);
  const cutoff = date(event.deadline);
  const full = start.year !== DateTime.fromMillis(serverTime, { zone: event.timeZone }).year || cutoff.year !== start.year;
  const display = (at: DateTime) => at.toFormat(full ? 'ccc, d LLL yyyy · h:mm a' : 'ccc, d LLL · h:mm a');
  const zone = start.offset === cutoff.offset ? 'GMT' + start.toFormat('Z') : event.timeZone;
  const pageTitle = !isEvent ? registration ? 'Response received' : 'Form' : registration ? 'RSVP confirmed' : 'RSVP';
  useEffect(() => { document.title = event.title + ' · ' + pageTitle; }, [event.title, pageTitle]);

  return (
    <main className={styles.canvas}>
      <article className={styles.paper + (schedule ? ' ' + styles.work : '')}>
        <header className={styles.mast}>
          <span className={styles.wordmark}>{registration
            ? <span className={styles.confirmed}><CircleCheck size={18}/>{isEvent ? 'RSVP confirmed' : 'Response received'}</span>
            : schedule ? 'Work availability' : !isEvent ? 'Team form' : dinner ? 'Dinner invitation' : 'Event invitation'}</span>
        </header>
        <section className={styles.hero}>
          {registration ? <h1 className={styles.congrats}>{isEvent ? 'Congratulations!' : 'Thank you!'}</h1>
            : <h1 className={event.title.length > 18 ? styles.long : undefined}>{event.title}</h1>}
          <TeamMark className={styles.mark}/>
          {registration && <p className={styles.eventName}>{event.title}</p>}
          {event.description && <p className={styles.description}>{event.description}</p>}
        </section>
        <div className={styles.body}>
          <section className={styles.details} aria-label="Event details">
            <dl>
              {schedule && <div>
                <dt><CalendarDays/>Dates</dt>
                <dd>{dayLabel(schedule.from,'en',true)} – {dayLabel(schedule.to,'en',true)}</dd>
              </div>}
              {schedule?.sites.length === 1 && <div>
                <dt><MapPin/>Location</dt>
                <dd>{schedule.sites[0]}</dd>
              </div>}
              {isEvent && <div>
                <dt><CalendarDays/>When</dt>
                <dd><time dateTime={event.startsAt}>{display(start)}</time></dd>
              </div>}
              {isEvent && <div>
                <dt><MapPin/>Where</dt>
                <dd>{event.venue}{event.address && <span className={styles.address}>{event.address}</span>}</dd>
              </div>}
              {event.preparation && <div>
                <dt><ClipboardList/>{isEvent ? 'Get ready' : 'Instructions'}</dt>
                <dd>{event.preparation}</dd>
              </div>}
              <div>
                <dt><AlarmClock/>{isEvent ? 'RSVP by' : 'Submit by'}</dt>
                <dd><time dateTime={event.deadline}>{display(cutoff)}</time></dd>
              </div>
            </dl>
            <p className={styles.timezone}>{!isEvent ? 'Local time · '+event.timeZone : 'All times are local to the venue (' + zone + ').'}</p>
          </section>
          {registration
            ? <Receipt event={event} registration={registration} />
            : <Signup eventId={event.id} status={event.status} deadline={event.deadline}
                serverTime={serverTime} phoneRegion={event.phoneRegion} config={event.form} />}
        </div>
      </article>
    </main>
  );
}
