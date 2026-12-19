"use client";

import { useEffect, useState } from "react";
import { CalendarDays, ChevronRight, Plus } from "lucide-react";
import type { TeamEvent } from "@/lib/types";
import { adminEvent, useRemote } from "./api";
import { CopyLink, Loading, Problem, SearchBox, State, localDate } from "./UI";
import { BackupControls } from "./BackupControls";
import s from "./admin.module.css";

function EventRow({ event }: { event: TeamEvent }) {
  const start = localDate(event.startsAt, event.timeZone);
  const schedule = event.form.schedule;
  const rsvp = event.form.kind === "event";
  const cutoff = localDate(event.deadline, event.timeZone);
  return (
    <li className={s.event}>
      <div className={s.date}>
        <strong>{start.toFormat("d LLL")}</strong>
        <span>{start.toFormat("ccc yyyy")}</span>
      </div>
      <div className={s.eventName}>
        <div className={s.nameLine}>
          <a className={s.eventLink} href={adminEvent(event.id)}>
            {event.title}
          </a>
          <State event={event} />
        </div>
        <div className={s.location}>{schedule ?
          "Availability" + " · " + schedule.from + " – " + schedule.to :
          rsvp ? <>{start.toFormat("h:mm a")}<i aria-hidden />{event.venue}</> : "Custom form"}</div>
      </div>
      <div className={s.eventCount}>
        <span>{rsvp ? "Guests" : "Replies"}</span><strong>{event.count}</strong>
      </div>
      <div className={s.cutoff}>
        <span>{rsvp ? "RSVP by" : "Submit by"}</span>{event.closedAt ? "Closed early" : cutoff.toFormat("d LLL h:mm a")}
      </div>
      <CopyLink compact event={event} />
      <ChevronRight className={s.rowArrow} size={18} aria-hidden />
    </li>
  );
}

export function EventIndex() {
  const { data, problem, busy, refresh } = useRemote<{ events: TeamEvent[] }>("/events", true);
  const [past, setPast] = useState(false);
  const [deleted, setDeleted] = useState(false);
  useEffect(() => {
    try {
      if (sessionStorage.getItem("ct_event_deleted")) {
        sessionStorage.removeItem("ct_event_deleted");
        setDeleted(true);
      }
    } catch { /* Storage is optional. */ }
  }, []);
  useEffect(() => {
    if (!deleted) return;
    const timer = window.setTimeout(() => setDeleted(false), 5000);
    return () => window.clearTimeout(timer);
  }, [deleted]);
  const [query, setQuery] = useState("");
  const now = Date.now();
  const events = data?.events ?? [];
  const active = (event:TeamEvent) => event.form.schedule ?
    event.form.schedule.to >= (localDate(new Date(now).toISOString(),event.timeZone).toISODate() ?? "") :
    Date.parse(event.startsAt) > now;
  const upcoming = events.filter(active);
  const previous = events.filter(event => !active(event));
  const keyword = query.trim().toLocaleLowerCase();
  const selected = past ? previous : upcoming;
  const visible = selected
    .filter(event => [event.title, event.venue, event.address, ...(event.form.schedule?.sites ?? [])]
      .some(text => text.toLocaleLowerCase().includes(keyword)))
    .sort((a, b) => (past ? -1 : 1) * (Date.parse(a.startsAt) - Date.parse(b.startsAt)));

  return (
    <section>
      <div className={s.heading}>
        <h1>Events</h1>
        <a href="/admin/new" className={s.primary}><Plus size={18} aria-hidden />New event</a>
      </div>

      {deleted && <p className={s.deletedNotice} role="status">Event deleted. The link is no longer active.</p>}
      <div className={s.indexBar}>
        <div className={s.tabs} role="group" aria-label="Event dates">
          <button type="button" aria-pressed={!past} onClick={() => setPast(false)}>
            Upcoming{data && <span>{upcoming.length}</span>}
          </button>
          <button type="button" aria-pressed={past} onClick={() => setPast(true)}>
            Past{data && <span>{previous.length}</span>}
          </button>
        </div>
        <SearchBox label="Find an event or venue" query={query} onChange={setQuery} />
      </div>
      {problem && <Problem text={problem} retry={refresh} />}
      {!data && busy && <Loading />}
      {data && (visible.length
        ? <ul className={s.eventList}>{visible.map(event => <EventRow key={event.id} event={event} />)}</ul>
        : <div className={s.empty}>
            <CalendarDays aria-hidden size={35} strokeWidth={1.25} />
            <h2>{keyword ? "No matching events" : past ? "No past events" : "No upcoming events"}</h2>
            {!keyword && !past && <p className={s.emptyHelp}>Create an event to collect RSVPs, check work availability or ask the team a question.</p>}
            {keyword
              ? <button className={s.quiet} type="button" onClick={() => setQuery("")}>Clear search</button>
              : !past && <a href="/admin/new" className={s.quiet}>Create an event</a>}
          </div>
      )}
      {data && <BackupControls empty={events.length === 0} refresh={refresh} />}
    </section>
  );
}
