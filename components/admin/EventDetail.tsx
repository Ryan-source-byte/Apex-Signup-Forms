"use client";

import { useState, type FormEvent } from "react";
import { ArrowUpRight, CalendarDays, Clock3, Download, LoaderCircle, Lock, MapPin, Pencil, RefreshCw, Trash2, Users } from "lucide-react";
import { Availability, Questions, Answers, submission } from "@/components/FormFields";
import { calendar, dayLabel, hours, parseResponse } from "@/lib/forms";
import type { EventDetail as Detail, TeamEvent, Registration, FormResponse } from "@/lib/types";
import { adminEvent, eventPath, invitePath, message, request, useRemote } from "./api";
import { Back, CopyLink, formatDate, localDate, Loading, Modal, Problem, SearchBox, State } from "./UI";
import s from "./admin.module.css";

type Change = { type: "edit" | "cancel"; row: Registration } | { type: "close" };

export function EventDetail({ id }: { id: string }) {
  const { data, busy, problem, refresh } = useRemote<Detail>(eventPath(id), true);
  const [change, setChange] = useState<Change>();
  const [deleting, setDeleting] = useState(false);
  const [query, setQuery] = useState("");
  const [workDate,setWorkDate] = useState("");
  const [site,setSite] = useState("");
  if (!data) return <><Back />{problem ? <Problem text={problem} retry={refresh} /> : <Loading />}</>;

  const { registrations } = data;
  const event = data.event;
  const needle = query.trim().toLocaleLowerCase();
  const digits = needle.replace(/\D/g, "");
  const schedule = event.form.schedule;
  const rsvp = event.form.kind === "event";
  const responses = registrations.filter(person => !needle ||
    person.name.toLocaleLowerCase().includes(needle) ||
    (digits && person.phone.replace(/\D/g, "").includes(digits)));
  const selected = (person:Registration) => (person.response?.days ?? []).filter(day=>
    (!workDate || workDate === day.date) && (!site || day.sites.includes(site)));
  const matches = schedule && (workDate || site) ? responses.filter(person=>selected(person).length) : responses;
  const matchingDays = schedule ? matches.flatMap(selected) : [];
  const local = localDate(event.startsAt, event.timeZone);

  return (
    <section>
      <Back />
      {problem && <Problem text={problem} stale retry={refresh} />}
      <div className={s.heading}>
        <div className={s.titleLine}><h1>{event.title}</h1><State event={event} /></div>
        <div className={s.tools}>
          <a href={"/admin/new?copy="+encodeURIComponent(id)} className={s.secondary}>Duplicate</a>
          <a href={adminEvent(id) + "/edit"} className={s.secondary}>
            <Pencil size={15} aria-hidden />Edit event
          </a>
          {event.status === "open" && <button type="button" className={s.secondary} onClick={() => setChange({ type: "close" })}>
            <Lock size={15} aria-hidden />{rsvp ? "Close RSVPs" : "Close form"}
          </button>}
          <button type="button" className={s.secondary + " " + s.deleteEvent} onClick={() => setDeleting(true)}>
            <Trash2 size={15} aria-hidden />Delete event
          </button>
        </div>
      </div>

      <div className={s.details}>
        {event.form.kind !== "custom" && <div><CalendarDays aria-hidden size={17} /><span>{schedule ? dayLabel(schedule.from,"en",true)+" – "+dayLabel(schedule.to,"en",true) : local.toFormat("ccc, d LLL yyyy · h:mm a")} · {event.timeZone}</span></div>}
        {(schedule || rsvp) && <div><MapPin aria-hidden size={17} /><span>{schedule ? schedule.sites.join(" / ") : event.venue + (event.address ? " · " + event.address : "")}</span></div>}
        <div><Clock3 aria-hidden size={17} /><span>{event.closedAt ? "Closed on " : rsvp ? "RSVP by " : "Submit by "}{formatDate(event.closedAt ?? event.deadline, event.timeZone)}</span></div>
      </div>
      <div className={s.share}>
        <CopyLink event={event} />
        <a className={s.quiet} href={invitePath(id)} target="_blank" rel="noopener noreferrer">{rsvp ? "View invitation" : "View form"} <ArrowUpRight aria-hidden size={16} /></a>
      </div>
      <div className={s.rosterBar}>
        <div className={s.rosterTitle}>
          <h2>{rsvp ? "Guest list" : "Responses"}<span>{event.count}</span></h2>
          <button className={s.icon} aria-label="Refresh responses" title="Refresh responses" type="button" onClick={refresh} disabled={busy}>
            <RefreshCw size={15} className={busy ? s.spin : ""} aria-hidden />
          </button>
        </div>
        <SearchBox query={query} onChange={setQuery} label="Find a name or number" />
        <Export event={event} />
      </div>
      {schedule && <section className={s.workFilter}>
        <div>
          <select className={s.control} aria-label="Filter by date" value={workDate} onChange={e=>setWorkDate(e.target.value)}>
            <option value="">All dates</option>
            {calendar(schedule.from,schedule.to).map(date=><option key={date} value={date}>
              {dayLabel(date,"en")} · {responses.filter(p=>p.response?.days?.some(d=>d.date===date && (!site || d.sites.includes(site)))).length} available
            </option>)}
          </select>
          <select className={s.control} aria-label="Filter by location" value={site} onChange={e=>setSite(e.target.value)}>
            <option value="">All locations</option>
            {schedule.sites.map(v=><option key={v} value={v}>{v}</option>)}
          </select>
        </div>
        <p aria-live="polite"><strong>{matches.filter(p=>selected(p).length).length} available · {hours(matchingDays,schedule)} h</strong>
          {" · Unavailable throughout "}{responses.filter(p=>p.response?.unavailable).length}</p>
        <p className={s.hint}>Hours count once per person and date. Export includes all responses and daily details.</p>
        {schedule.teamCHours && <p className={s.hint}>A full day counts as 9 hours after a 1-hour lunch break. Mandurah starts at 8 am and counts from 7 am.</p>}
      </section>}
      {matches.length > 0 ?
        <table className={s.roster} aria-label={rsvp ? "Registered guests" : "Current responses"}>
          <thead><tr>
            <th scope="col">Name</th><th scope="col">Mobile</th>
            <th scope="col">{rsvp ? "Registered at" : "Submitted"}</th><th scope="col">{schedule || event.form.fields.length ? "Response" : "Note"}</th><th scope="col">Actions</th>
          </tr></thead>
          <tbody>
            {matches.map(person => (
              <tr key={person.id}>
                <th scope="row">{person.name}</th>
                <td>{person.phone}</td>
                <td><time data-kind={event.form.kind} dateTime={person.createdAt}>{formatDate(person.createdAt, event.timeZone)}</time></td>
                <td className={s.guestNote}>
                  {(schedule || event.form.fields.length>0) && <details className={s.readAnswer} open={!!workDate || !!site}>
                    <summary>{schedule ? person.response?.unavailable ? "Unavailable throughout" :
                      selected(person).length + (selected(person).length === 1 ? " day" : " days") + " · " + hours(selected(person),schedule) + " h" : "View answers"}</summary>
                    <Answers compact config={event.form} response={schedule ? {...person.response,days:selected(person)} : person.response}/>
                  </details>}
                  {person.note && <span>Note · </span>}{person.note}</td>
                <td className={s.cellActions}>
                  <button className={s.quiet} type="button" onClick={() => setChange({ type: "edit", row: person })}>Edit</button>
                  <button className={s.quiet} type="button" onClick={() => setChange({ type: "cancel", row: person })}>{rsvp ? "Cancel RSVP" : "Withdraw"}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        : <div className={s.empty}>
            <Users size={32} strokeWidth={1.25} aria-hidden />
            <h2>{needle || site || workDate ? "No matching responses" : rsvp ? "No RSVPs yet" : "No responses yet"}</h2>
            {needle && <button type="button" className={s.quiet} onClick={() => setQuery("")}>Clear search</button>}
          </div>}
      {deleting && <DeleteDialog event={event} dismiss={() => setDeleting(false)} />}
      {change && <ChangeDialog event={event} change={change}
        dismiss={() => setChange(undefined)}
        done={() => {
          setChange(undefined);
          setQuery("");
          void refresh();
        }} />}
    </section>
  );
}

function DeleteDialog({ event, dismiss }: { event: TeamEvent; dismiss: () => void }) {
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState("");
  const period = event.form.schedule;
  const date = period
    ? dayLabel(period.from,"en",true) + " – " + dayLabel(period.to,"en",true)
    : (event.form.kind === "custom" ? "Due " : "") + formatDate(event.startsAt, event.timeZone);

  async function remove() {
    if (pending) return;
    setPending(true);
    setProblem("");
    try {
      await request(eventPath(event.id), "DELETE");
      try {
        sessionStorage.setItem("ct_event_deleted", "1");
      } catch { /* Navigation still works without the confirmation notice. */ }
      window.location.replace("/admin");
    } catch (err) {
      setProblem(message(err));
      setPending(false);
    }
  }

  return <Modal title="Delete this event?" onDismiss={dismiss} busy={pending}>
    <div className={s.deleteSummary}>
      <strong>{event.title}</strong>
      <span>{date}</span>
      <span>{event.count}{event.count === 1 ? " active response" : " active responses"}</span>
    </div>
    <p className={s.confirm}>This permanently deletes the event and all responses, including withdrawn ones. The event link and confirmation cards will stop working. This cannot be undone. Export to Excel first if you need a copy.</p>
    {problem && <p className={s.error} role="alert">{problem}</p>}
    <div className={s.dialogActions}>
      <button type="button" className={s.secondary} disabled={pending} onClick={dismiss}>
        Keep event
      </button>
      <button type="button" className={s.primary + " " + s.deleteConfirm} disabled={pending} onClick={remove}>
        {pending ? <LoaderCircle size={16} className={s.spin} aria-hidden /> : <Trash2 size={15} aria-hidden />}
        {pending ? "Deleting…" : "Delete permanently"}
      </button>
    </div>
  </Modal>;
}

function ChangeDialog({ change, event, dismiss, done }: {
  change: Change; event: TeamEvent; dismiss: () => void; done: () => void;
}) {
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState("");
  const [value,setValue] = useState<FormResponse>(change.type === "edit" ? change.row.response ?? {} : {});
  const rsvp = event.form.kind === "event";
  const action = !rsvp ? { close:"Close form", edit:"Edit response", cancel:"Withdraw response" }[change.type] : { close: "Close RSVPs", edit: "Edit RSVP", cancel: "Cancel RSVP" }[change.type];

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    setProblem("");
    setPending(true);
    const path = eventPath(event.id);
    try {
      if (change.type === "close") {
        await request(path + "/close", "POST", {});
      } else {
        const route = path + "/registrations/" + encodeURIComponent(change.row.id);
        if (change.type === "cancel") await request(route, "DELETE");
        else {
          const form = new FormData(e.currentTarget);
          await request(route, "PUT", { name: form.get("name"), phone: form.get("phone"), note: form.get("note"), response:parseResponse(event.form,submission(value)) });
        }
      }
      done();
    } catch (error) {
      setProblem(message(error));
      setPending(false);
    }
  }

  return (
    <Modal title={action} onDismiss={dismiss} busy={pending}>
      <form method="post" onSubmit={submit} aria-busy={pending}>
        {change.type === "close"
          ? <p className={s.confirm}>{!rsvp ? "Close this form permanently? Existing responses will be kept." : ("Close RSVPs for “" + event.title + "” now? You’ll keep the guest list, but you won’t be able to reopen registration.")}</p>
          : change.type === "cancel"
            ? <p className={s.confirm}>{!rsvp ? "Withdraw the response from " : "Cancel the RSVP for "}<b>{change.row.name}</b> ({change.row.phone}){!rsvp ? "?" : "? This guest will be removed from the list and future Excel exports."}</p>
            : <div className={s.stack}>
                <label className={s.field}>Name
                  <input className={s.control} name="name" required maxLength={50} defaultValue={change.row.name} autoComplete="off" />
                </label>
                <label className={s.field}>Mobile
                  <input className={s.control} name="phone" type="tel" required maxLength={32} defaultValue={change.row.phone} autoComplete="off" />
                </label>
                {event.form.schedule && <Availability schedule={event.form.schedule} value={value} change={setValue}/>}
                <Questions config={event.form} value={value} change={setValue}/>
                <label className={s.field}>Note (optional)
                  <textarea className={s.control} name="note" maxLength={500} rows={3} defaultValue={change.row.note}/>
                </label>
              </div>}
        {problem && <p className={s.error} role="alert">{problem}</p>}
        <div className={s.dialogActions}>
          <button type="button" className={s.secondary} onClick={dismiss} disabled={pending}>Back</button>
          <button type="submit" className={s.primary} disabled={pending}>
            {pending ? "Saving…" : change.type === "edit" ? "Save changes" : change.type === "close" ? "Confirm closure" : rsvp ? "Cancel RSVP" : "Withdraw"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function Export({ event }: { event: TeamEvent }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function download() {
    setBusy(true);
    setError("");
    try {
      const [{ buildWorkbook }, detail] = await Promise.all([
        import("@/lib/excel"),
        request<Detail>(eventPath(event.id)),
      ]);
      const bytes = await buildWorkbook(detail.event, detail.registrations);
      const file = new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      const title = detail.event.title.replace(/[\\/:*?"<>|\p{Cc}]/gu, "-");
      const date = localDate(new Date().toISOString(), detail.event.timeZone).toISODate();
      link.download = title + (detail.event.form.kind === "event" ? "-guest-list-" : "-responses-") + date + ".xlsx";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (reason) {
      setError(message(reason));
    } finally {
      setBusy(false);
    }
  }
  return <>
    <button type="button" className={s.secondary} title="Download all current responses" onClick={download} disabled={busy}>
      {busy ? <LoaderCircle aria-hidden size={16} className={s.spin} /> : <Download aria-hidden size={16} />}
      Export Excel
    </button>
    {error && <p className={s.error} role="alert">{error}</p>}
  </>;
}
