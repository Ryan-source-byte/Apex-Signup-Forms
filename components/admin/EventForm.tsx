"use client";

import { useMemo, useState, type FormEvent } from "react";
import { LoaderCircle } from "lucide-react";
import { getCountries, getCountryCallingCode } from "libphonenumber-js/min";
import type { EventDetail, EventInput, EventText, TeamEvent } from "@/lib/types";
import { TemplatePicker, WorkSettings, QuestionBuilder, cleanLines } from "./FormBuilder";
import { parseForm } from "@/lib/forms";
import type { FormConfig, Question, Schedule } from "@/lib/types";
import { useAdmin } from "./AdminFrame";
import { adminEvent, eventPath, message, request, useRemote } from "./api";
import { Back, Loading, Problem, localDate } from "./UI";
import s from "./admin.module.css";

const zones = Array.from(new Set([
  "Australia/Perth", "Australia/Sydney", "Australia/Melbourne", "Australia/Adelaide",
  "Australia/Brisbane", "Australia/Darwin", "Australia/Hobart", "UTC",
  ...(typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : []),
]));
export function EventForm({ id, copy = false }: { id?: string; copy?: boolean }) {
  return id ? <FetchEvent id={id} copy={copy} /> : <Editor />;
}

function FetchEvent({ id, copy }: { id: string; copy: boolean }) {
  const { data, problem, refresh } = useRemote<EventDetail>(eventPath(id));
  if (problem) return <><Back /><Problem text={problem} retry={refresh} /></>;
  return data ? <Editor event={data.event} copy={copy} /> : <Loading />;
}

function formText(form: FormData): EventText {
  const get = (name: string) => String(form.get(name) ?? "").trim();
  return { title: get("title"), description: get("description"), venue: get("venue"),
    address: get("address"), preparation: get("preparation") };
}

function EventFields({ data, kind }: { data?: Partial<EventText>; kind: FormConfig["kind"] }) {
  const fields = [
    ["title", "Event name", kind === "event" ? "e.g. Team C Dinner" : kind === "availability" ? "e.g. Christmas availability" : "Form title", 80, false],
    ["description", "Description", "Introduce the event", 1000, true],
    ["venue", "Venue", "Venue name, floor or room", 120, false],
    ["address", "Address", "Street address", 300, false],
    ["preparation", kind === "event" ? "How to prepare" : "Instructions", kind === "event" ? "What to bring, when to arrive, etc." : "Additional information", 1500, true],
  ] as const;
  return fields.map(([key, label, placeholder, maxLength, multiline]) => {
    if (kind !== "event" && (key === "venue" || key === "address")) return null;
    const required = key === "title" || key === "venue";
    const props = {
      name: key,
      required, maxLength, defaultValue: data?.[key], placeholder, className: s.control,
    };
    return (
      <label className={s.field} key={key}>
        <span>{label}{!required && <small>Optional</small>}</span>
        {multiline ? <textarea {...props} rows={3} /> : <input {...props} autoComplete="off" />}
      </label>
    );
  });
}

function Editor({ event, copy = false }: { event?: TeamEvent; copy?: boolean }) {
  const { defaults } = useAdmin();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const zone = event?.timeZone ?? defaults.timeZone;
  const [region, setRegion] = useState(event?.phoneRegion ?? defaults.phoneRegion);
  const editing = !!event && !copy;
  const locked = editing && !!event.phoneRegionLocked;
  const [kind,setKind] = useState<FormConfig["kind"]>(event?.form.kind ?? "event");
  const [fields,setFields] = useState<Question[]>(event?.form.fields ?? []);
  const [schedule,setSchedule] = useState<Schedule>(event?.form.schedule ?? {from:"",to:"",sites:[]});
  const back = event ? adminEvent(event.id) : "/admin";
  const countries = useMemo(() => {
    const regions = new Intl.DisplayNames(["en-AU"], { type: "region" });
    const order = new Intl.Collator("en-AU");
    return getCountries().map(code => ({
      code, label: regions.of(code) + " (+" + getCountryCallingCode(code) + ")",
    })).sort((a, b) => order.compare(a.label, b.label));
  }, []);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const form = new FormData(e.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "").trim();
    let config: FormConfig;
    try {
      config = parseForm({ kind, fields:fields.map(q => ({...q,options:cleanLines(q.options)})),
        schedule:{...schedule,sites:cleanLines(schedule.sites)} });
    } catch (reason) { setError(message(reason)); return; }
    const input: EventInput = {
      form: config,
      ...formText(form),
      startsAt: text("startsAt"), deadline: text("deadline"),
      timeZone: text("timeZone") || zone, phoneRegion: region,
    };
    if (!input.title || (kind === "event" && !input.venue)) {
      setError("Enter an event name and venue.");
      return;
    }
    if (kind === "event" && input.deadline > input.startsAt) {
      setError("Registration must close by the event start time.");
      return;
    }
    setError("");
    setPending(true);
    try {
      const result = await request<{ event: TeamEvent }>(
        editing ? eventPath(event.id) : "/events", editing ? "PUT" : "POST", input,
      );
      window.location.replace(adminEvent(result.event.id));
    } catch (reason) {
      setError(message(reason));
      setPending(false);
    }
  }

  const asInput = (iso?: string) => iso ? localDate(iso, zone).toFormat("yyyy-MM-dd'T'HH:mm") : "";

  return (
    <div className={s.editor}>
      <Back href={back} label={event ? "Event details" : "Events"} />
      <div className={s.heading}><h1>{copy ? "Duplicate event" : editing ? "Edit event" : "New event"}</h1></div>
      <form method="post" onSubmit={submit} aria-busy={pending}>
        <TemplatePicker kind={kind} change={setKind} locked={locked}/>
        {copy && <p className={s.hint}>Only the content and form settings are copied. The new link will start with no responses.</p>}
        <section className={s.formGroup} aria-labelledby="arrangements">
          <h2 id="arrangements">Event details</h2>
          <div className={s.stack}>
            <EventFields kind={kind} data={event} />
          </div>
        </section>
        {kind === "availability" && <WorkSettings value={schedule} change={setSchedule} locked={locked}/>}
        <QuestionBuilder fields={fields} change={setFields} locked={locked}/>
        <section className={s.formGroup} aria-labelledby="dates">
          <h2 id="dates">{kind === "event" ? "Time and RSVPs" : "Submission settings"}</h2>
          <div className={s.stack}>
            <label className={s.field}>
              Event time zone
              <select name="timeZone" disabled={locked && kind === "availability"} defaultValue={zone} className={s.control}>
                {!zones.includes(zone) && <option value={zone}>{zone}</option>}
                {zones.map(z => <option value={z} key={z}>{z}</option>)}
              </select>
            </label>
            <div className={kind === "event" ? s.twoFields : s.stack}>
              {kind === "event" && <label className={s.field}>
                Event time
                <input name="startsAt" required type="datetime-local" defaultValue={copy ? "" : asInput(event?.startsAt)} className={s.control} />
              </label>}
              <label className={s.field}>
                {kind === "event" ? "RSVP deadline" : "Submit by"}
                <input name="deadline" required type="datetime-local" defaultValue={copy ? "" : asInput(event?.deadline)} className={s.control} />
              </label>
            </div>
            {editing && event.closedAt && <p className={s.hint}>This form was closed manually. Changing the deadline will not reopen it.</p>}
            <label className={s.field}>
              Default phone region
              <select name="phoneRegion" value={region} onChange={e => setRegion(e.target.value)} className={s.control} disabled={locked}>
                {countries.map(country => <option key={country.code} value={country.code}>{country.label}</option>)}
              </select>
              <span className={s.hint}>Applies to numbers without a country code. Locked after the first response.</span>
            </label>
          </div>
        </section>
        {error && <p className={s.error} role="alert">{error}</p>}
        <div className={s.footer}>
          <a href={back} className={s.quiet}>Cancel</a>
          <button type="submit" className={s.primary} disabled={pending}>
            {pending ? <>Saving… <LoaderCircle size={16} className={s.spin} aria-hidden /></> : editing ? "Save changes" : "Create event"}
          </button>
        </div>
      </form>
    </div>
  );
}
