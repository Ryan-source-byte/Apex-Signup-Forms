'use client';

import { useMemo, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { calendar, countedStart, dayLabel, fullShift, hours, lunchMinutes, minutes } from '@/lib/forms';
import type { FormConfig, FormResponse, Schedule, WorkDay } from '@/lib/types';
import s from './fields.module.css';

type Props = {
  config: FormConfig;
  value: FormResponse;
  change: (next: FormResponse) => void;
};
type Slot = Omit<WorkDay,'date'>;
const toggle = (list:string[], value:string) => list.includes(value) ? list.filter(v=>v!==value) : [...list,value];
const sorted = (days:WorkDay[]) => days.slice().sort((a,b)=>a.date.localeCompare(b.date));

function SlotEditor({ value, schedule, change }: {
  value: Slot; schedule:Schedule; change:(slot: Slot)=>void;
}) {
  const valid = minutes(value) > 0;
  return <div className={s.slot}>
    <div className={s.clock}>
      <label>From<input type="time" value={value.start} onChange={e=>change({...value,start:e.target.value,lunch:undefined})}/></label>
      <label>To<input type="time" value={value.end} onChange={e=>change({...value,end:e.target.value,lunch:undefined})}/></label>
      <strong>{valid ? hours([value],schedule) + ' h' : '—'}</strong>
    </div>
    {!valid && <p className={s.warn}>End time must be later on the same day.</p>}
    {schedule.teamCHours && valid && (fullShift(value,schedule)
      ? <p className={s.muted}>Hours exclude a 1-hour lunch break.</p>
      : minutes(value)>60 && <label className={s.unavailable}>
          <input type="checkbox" checked={!!lunchMinutes(value,schedule)}
            onChange={e=>change({...value,lunch:e.target.checked})}/>Deduct a 1-hour lunch break
        </label>)}
    {schedule.sites.length > 1 && <>
      <div className={s.caption}>Locations · select all that suit</div>
      <div className={s.sites}>
        {schedule.sites.map(site=><button type="button" aria-pressed={value.sites.includes(site)} key={site}
          onClick={()=>change({...value,sites:toggle(value.sites,site)})}>
          {value.sites.includes(site) && <Check size={14} aria-hidden/>}{site}
        </button>)}
      </div>
    </>}
  </div>;
}

export function Availability({ schedule, value, change }: Omit<Props,'config'> & {schedule:Schedule}) {
  const dates = useMemo(()=>calendar(schedule.from,schedule.to),[schedule.from,schedule.to]);
  const days = value.days ?? [];
  const fixedSite = schedule.sites.length === 1 ? schedule.sites[0] : undefined;
  const [base,setBase] = useState<Slot>(() => {
    const first = days[0];
    return {
      start:first?.start ?? (schedule.teamCHours ? '07:00' : '08:00'),
      end:first?.end ?? (schedule.teamCHours ? '17:00' : '16:00'),
      sites:fixedSite ? [fixedSite] : first?.sites ?? [],
      lunch:first?.lunch,
    };
  });
  const [custom,setCustom] = useState<string[]>(() => days.filter(d => d.start!==base.start || d.end!==base.end ||
    lunchMinutes(d,schedule)!==lunchMinutes(base,schedule) ||
    d.sites.length!==base.sites.length || d.sites.some((site,i)=>site!==base.sites[i])).map(d=>d.date));
  const [expanded,expand] = useState('');
  const byDate = new Map(days.map(d=>[d.date,d]));
  const choose = (next:string[]) => {
    const keep = new Set(next);
    setCustom(custom.filter(date=>keep.has(date)));
    if (!keep.has(expanded)) expand('');
    change({...value,unavailable:false,days:sorted(next.map(date=>byDate.get(date) ?? {...base,date}))});
  };
  function adjust(slot:Slot) {
    setBase(slot);
    change({...value,days:days.map(day=>custom.includes(day.date) ? day : {...slot,date:day.date})});
  }
  const longList = days.length > 4;
  const offset = (new Date(schedule.from).getUTCDay()+6)%7;
  const weekdays = 'Mo Tu We Th Fr Sa Su'.split(' ');
  return <section className={s.avail}>
    <div className={s.head}>
      <h3>Available dates</h3>
      <b aria-live="polite">{value.unavailable ? 0 : days.length}{!value.unavailable && days.length === 1 ? ' day' : ' days'} · {value.unavailable ? 0 : hours(days,schedule)} h</b>
    </div>
    <label className={s.unavailable}><input type="checkbox" checked={!!value.unavailable}
      onChange={e=>change({...value,unavailable:e.target.checked})}/>I’m unavailable for the entire period</label>
    {!value.unavailable && <>
      <div className={s.days} role="group" aria-label="Choose dates">
        {weekdays.map(w=><span key={w}>{w}</span>)}
        {dates.map((date,i)=>{
          const d = new Date(date);
          const boundary = !i || d.getUTCDate()===1;
          const special = custom.includes(date);
          return <button key={date} type="button" aria-label={dayLabel(date,'en',true)}
            style={!i ? {gridColumnStart:offset+1} : undefined} data-custom={special}
            aria-pressed={byDate.has(date)} onClick={()=>choose(toggle(days.map(day=>day.date),date))}>
            {boundary && <small>{d.toLocaleDateString('en-AU',{month:'short',timeZone:'UTC'})}</small>}
            {d.getUTCDate()}
          </button>;
        })}
      </div>
      <div className={s.links}>
        <button type="button" onClick={()=>choose(dates)}>All days</button>
        <button type="button" onClick={()=>choose(dates.filter(date=>(new Date(date).getUTCDay()+6)%7 < 5))}>Mon–Fri only</button>
        <button type="button" disabled={!days.length} onClick={()=>choose([])}>Clear</button>
      </div>
      <h3>{fixedSite ? 'Usual hours' : 'Usual hours and locations'}</h3>
      {fixedSite && <p className={s.muted}>All shifts are at <strong>{fixedSite}</strong>.</p>}
      {schedule.teamCHours && <p className={s.muted}>
        A full day is 7 am to 5 pm, with 9 working hours after lunch.
        {schedule.sites.some(site=>site.toLowerCase()==='mandurah') &&
          ' Work starts at 8 am in Mandurah, but hours count from 7 am. Keep 7 am selected for a full day.'}
      </p>}
      <p className={s.muted}>Applies to every selected day unless you change it below.</p>
      <SlotEditor value={base} schedule={schedule} change={adjust}/>
      {!!days.length && <details className={s.exceptions} key={String(longList)} open={!longList}>
        <summary>Review and adjust dates · {days.length}</summary>
        {days.map(d=>{
          const open = d.date===expanded;
          const own = custom.includes(d.date);
          return <div key={d.date} className={s.each}>
            <button type="button" className={s.toggleDay} aria-expanded={open} onClick={()=>expand(open ? '' : d.date)}>
              <span>{dayLabel(d.date,'en')}{own && <em>Custom</em>}</span>
              <span>{d.start}–{d.end} · {hours([d],schedule)} h
                <small>{d.sites.length ? d.sites.join(' / ') : 'Choose a location'}</small>
              </span>
              <ChevronDown size={16} aria-hidden/>
            </button>
            {open && <div className={s.dayEditor}>
              <SlotEditor value={d} schedule={schedule} change={slot=>{
                if (!own) setCustom([...custom,d.date]);
                change({...value,days:days.map(other=>other.date===d.date ? {...slot,date:d.date} : other)});
              }}/>
              <div className={s.links}>
                {own && <button type="button" onClick={()=>{
                  setCustom(custom.filter(date=>date!==d.date));
                  change({...value,days:days.map(other=>other.date===d.date ? {...base,date:d.date} : other)});
                }}>{fixedSite ? 'Use usual hours' : 'Use usual hours and locations'}</button>}
                <button type="button" onClick={()=>expand('')}>Done</button>
              </div>
            </div>}
          </div>;
        })}
      </details>}
    </>}
  </section>;
}

export function Questions({config,value,change}:Props) {
  if (!config.fields.length) return null;
  return <div className={s.questions}>
    {config.fields.map(q=>{
      const answer = value.answers?.[q.id] ?? '';
      const single = typeof answer==='string' ? answer : '';
      const multi = Array.isArray(answer) ? answer : [];
      const label = q.label;
      const set = (v:string|string[])=>change({...value,answers:{...value.answers,[q.id]:v}});
      return <fieldset key={q.id}>
        <legend>{label}{q.required ? <sup> *</sup> : <small>Optional</small>}</legend>
        {q.type === 'multi' ? <div className={s.sites}>
          {q.options.map(o=><button key={o} type="button" aria-pressed={multi.includes(o)} onClick={()=>set(toggle(multi,o))}>
            {multi.includes(o) && <Check size={14} aria-hidden/>}{o}
          </button>)}
        </div> : q.type === 'single' ?
          <select aria-label={label} required={q.required} value={single} onChange={e=>set(e.target.value)}>
            <option value="">Choose an option</option>
            {q.options.map(o=><option key={o} value={o}>{o}</option>)}
          </select> : q.type === 'long' ?
          <textarea rows={3} aria-label={label} required={q.required} maxLength={1000} value={single} onChange={e=>set(e.target.value)}/> :
          <input type={q.type} step={q.type==='number'?'any':undefined} aria-label={label}
            maxLength={200} required={q.required} value={single} onChange={e=>set(e.target.value)}/>}
      </fieldset>;
    })}
  </div>;
}

function formatAnswer(value?: string | string[]) {
  return Array.isArray(value) ? value.join(' / ') : value;
}

// The same summary appears in the private card and the organiser's review.
export function Answers({config,response,compact=false}:{config:FormConfig; response?:FormResponse; compact?:boolean}) {
  if (!config.schedule && !config.fields.length) return null;
  const days = response?.days ?? [];
  const schedule = config.schedule;
  return <div className={s.summary}>
    {schedule && <>
      {!compact && <strong>{response?.unavailable ? 'Unavailable throughout' :
        days.length + (days.length === 1 ? ' day' : ' days') + ' · ' + hours(days,schedule) + ' h'}</strong>}
      {days.map(d=><div key={d.date}>
        <span>{dayLabel(d.date,'en')}</span>
        <div>{d.start}–{d.end} · {hours([d],schedule)} h<small>{d.sites.join(' / ')}</small>
          {countedStart(d,schedule)!==d.start && <small>Counted from 7 am</small>}
          {!!lunchMinutes(d,schedule) && <small>1-hour lunch excluded</small>}</div>
      </div>)}
    </>}
    {config.fields.map(q=><div key={q.id}>
      <span>{q.label}</span><div>{formatAnswer(response?.answers?.[q.id]) || '—'}</div>
    </div>)}
  </div>;
}

export function submission(value:FormResponse): FormResponse {
  return value.unavailable ? {...value,days:[]} : value;
}
