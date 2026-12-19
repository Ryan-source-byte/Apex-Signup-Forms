"use client";

import { ArrowDown, ArrowUp, CalendarRange, ClipboardList, CalendarDays, Plus, Trash2 } from "lucide-react";
import type { FormConfig, FieldKind, Question, Schedule } from "@/lib/types";
import { calendar } from "@/lib/forms";
import s from "./admin.module.css";

type Kind = FormConfig["kind"];

export function TemplatePicker({ kind, change, locked }: {
  kind: Kind; change: (next: Kind) => void; locked: boolean;
}) {
  const choices = [
    ["event", CalendarDays, "Event RSVP", "Dinners, training and meetings"],
    ["availability", CalendarRange, "Work availability", "Dates, hours and locations"],
    ["custom", ClipboardList, "Custom form", "Build your own questionnaire"],
  ] as const;
  return <section className={s.templates}>
    <div className={s.choices} role="group" aria-label="Form type">
      {choices.map(([id,Icon,label,detail]) => <button key={id} type="button" disabled={locked && id !== kind}
        aria-pressed={kind === id} onClick={() => change(id)}>
        <Icon size={19} aria-hidden/><strong>{label}</strong><span>{detail}</span>
      </button>)}
    </div>
    {locked && <p className={s.hint}>Responses exist. Duplicate this event to change its type, date range, work locations or questions.</p>}
  </section>;
}

const lines = (text: string) => text.split(/\r?\n/);
export const cleanLines = (list: string[]) => list.map(txt => txt.trim()).filter(Boolean);

export function WorkSettings({ value, change, locked }: {
  value: Schedule; change: (next: Schedule) => void; locked: boolean;
}) {
  const range = calendar(value.from,value.to);
  return <section className={s.formGroup}>
    <h2>Work availability</h2>
    <div className={s.stack}>
      <div className={s.twoFields}>
        <label className={s.field}>First date
          <input className={s.control} type="date" required value={value.from} disabled={locked}
            onChange={e => change({...value,from:e.target.value})}/>
        </label>
        <label className={s.field}>Last date
          <input className={s.control} type="date" required value={value.to} min={value.from} disabled={locked}
            onChange={e => change({...value,to:e.target.value})}/>
        </label>
      </div>
      {!!range.length && <p className={s.hint}>{range.length}{range.length === 1 ? " day" : " days"} inclusive. Staff can adjust hours for each date.</p>}
      <label className={s.field}>Work locations (one per line)
        <textarea className={s.control} rows={4} disabled={locked} required value={value.sites.join("\n")}
          placeholder="e.g. Perth CBD" onChange={e => change({...value,sites:lines(e.target.value)})}/>
        <span className={s.hint}>One location applies automatically to every shift. Add more to let staff choose locations for each date.</span>
      </label>
      <label className={s.field}>
        <span><input type="checkbox" checked={!!value.teamCHours} disabled={locked}
          onChange={e=>change({...value,teamCHours:e.target.checked})}/> Use Team C hours</span>
        <span className={s.hint}>7 am to 5 pm with a 1-hour lunch excluded. In Mandurah, work starts at 8 am and hours count from 7 am. Staff can adjust lunch for shorter shifts.</span>
      </label>
    </div>
  </section>;
}

export function QuestionBuilder({ fields, change, locked }: {
  fields: Question[]; change: (next: Question[]) => void; locked: boolean;
}) {
  const types: Record<FieldKind,string> = {
    text:"Short text", long:"Paragraph", number:"Number",
    single:"Single choice",multi:"Multiple choice",date:"Date",
  };
  function add() {
    change([...fields,{id:"q"+crypto.randomUUID(),type:"text",label:"",options:[],required:false}]);
  }
  function swap(i:number,j:number) {
    const next = fields.slice();
    [next[i],next[j]] = [next[j],next[i]];
    change(next);
  }
  return <section className={s.formGroup}>
    <h2>Form questions</h2>
    <div className={s.stack}>
      <p className={s.hint}>Name, mobile and an optional note are included.</p>
      {fields.map((f,i) => {
        const edit = (patch:Partial<Question>) => change(fields.map(other => f === other ? {...f,...patch} : other));
        return <fieldset key={f.id} className={s.question} disabled={locked}>
          <div className={s.questionBar}>
            <strong>Question {i+1}</strong>
            <label><input type="checkbox" checked={f.required} onChange={e => edit({required:e.target.checked})}/> Required</label>
            {!locked && <>
              <button type="button" className={s.icon} aria-label="Move up" disabled={!i} onClick={() => swap(i,i-1)}><ArrowUp size={16}/></button>
              <button type="button" className={s.icon} aria-label="Move down" disabled={i === fields.length-1} onClick={() => swap(i,i+1)}><ArrowDown size={16}/></button>
              <button type="button" className={s.icon} aria-label="Remove question" onClick={() => change(fields.filter(q => q!==f))}><Trash2 size={16}/></button>
            </>}
          </div>
          <div className={s.questionFields}>
            <input className={s.control} required maxLength={160} value={f.label} aria-label="Question label"
              placeholder="e.g. Trade" onChange={e => edit({label:e.target.value})}/>
            <select className={s.control} value={f.type} aria-label="Question type"
              onChange={e => edit({type:e.target.value as FieldKind})}>
              {Object.entries(types).map(([type,label]) => <option key={type} value={type}>{label}</option>)}
            </select>
          </div>
          {(f.type === "single" || f.type === "multi") && <label className={s.field}>
            Options (one per line)
            <textarea rows={3} className={s.control} required value={f.options.join("\n")} onChange={e => edit({options:lines(e.target.value)})}/>
          </label>}
        </fieldset>;
      })}
      {!locked && fields.length < 30 && <button className={s.secondary} type="button" onClick={add}><Plus size={16}/>Add question</button>}
    </div>
  </section>;
}
