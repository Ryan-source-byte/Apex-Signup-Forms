import type { FormConfig, FormResponse, Language, Question, Schedule, WorkDay } from './types.ts';

export const plainForm: FormConfig = { kind: 'event', fields: [] };
export class FormError extends Error {}
function check(valid: unknown, message: string): asserts valid {
  if (!valid) throw new FormError(message);
}

export function caption(raw: string, _language: Language = 'en') { return raw; }
export const siteCaption = caption;

export function answerText(response: FormResponse | undefined, field: Question, _language: Language = 'en') {
  const value = response?.answers?.[field.id];
  return Array.isArray(value) ? value.join(' / ') : value || '';
}

export function validDate(value: string) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
  const date = new Date(value + 'T00:00:00Z');
  return !isNaN(date.valueOf()) && date.toISOString().slice(0,10) === value;
}

// Use date-only keys throughout. Neither the browser's time zone nor DST should shift a selected day.
export function calendar(from: string, to: string) {
  const days: string[] = [];
  if (!validDate(from) || !validDate(to)) return days;
  for (let ms = Date.parse(from); ms <= Date.parse(to) && days.length < 366; ms += 86400000)
    days.push(new Date(ms).toISOString().slice(0,10));
  return days;
}

const dateFormats = new Map<string,Intl.DateTimeFormat>();
export function dayLabel(date: string, lang: Language, year = false) {
  const key = lang + (year ? 'Year' : 'Day');
  let fmt = dateFormats.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-AU', {
      timeZone: 'UTC', year: year ? 'numeric' : undefined, month: 'short',
      day: 'numeric', weekday: year ? undefined : 'short',
    });
    dateFormats.set(key,fmt);
  }
  return fmt.format(new Date(date));
}

export function minutes(day: Pick<WorkDay,'start'|'end'>) {
  const time = (s: string) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s)
    ? +s.slice(0,2) * 60 + +s.slice(3) : NaN;
  return time(day.end) - time(day.start);
}
type Shift = Omit<WorkDay, 'date'>;
export function countedStart(day: Shift, schedule: Schedule) {
  const mandurahDay = day.sites.length === 1 && day.sites[0].trim().toLowerCase() === 'mandurah'
    && day.start === '08:00' && day.end === '17:00';
  return schedule.teamCHours && mandurahDay ? '07:00' : day.start;
}

export function fullShift(day: Shift, schedule: Schedule) {
  return !!schedule.teamCHours && countedStart(day, schedule) <= '07:00' && day.end >= '17:00';
}

export function lunchMinutes(day: Shift, schedule: Schedule) {
  if (!schedule.teamCHours || !(minutes(day) > 60)) return 0;
  const includesLunch = day.lunch ?? (day.start <= '12:00' && day.end >= '13:00');
  return fullShift(day, schedule) || includesLunch ? 60 : 0;
}

export function hours(days: Shift[], schedule: Schedule) {
  const total = days.reduce((sum, d) => {
    if (!(minutes(d) > 0)) return sum;
    return sum + minutes({start:countedStart(d,schedule),end:d.end}) - lunchMinutes(d,schedule);
  }, 0);
  return Math.round(total * 100 / 60) / 100;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}
function text(v: unknown, limit: number, message: string) {
  check(typeof v === 'string' && v.length <= limit && !v.includes('\0'), message);
  return v.trim();
}
function labels(input: unknown) {
  const error = 'Enter up to 30 distinct options or locations, each up to 80 characters.';
  check(Array.isArray(input) && input.length > 0 && input.length <= 30, error);
  const items = input.map(item => text(item,80,error));
  check(items.every(s => s),error);
  check(new Set(items.map(item => item.toLowerCase())).size === items.length, error);
  return items;
}

export function parseForm(input: unknown): FormConfig {
  const error = 'Check the form type and questions.';
  check(isObject(input), error);
  const { kind, fields, schedule } = input;
  check(kind === 'event' || kind === 'custom' || kind === 'availability', error);
  check(Array.isArray(fields) && fields.length <= 30, error);
  const ids = new Set<string>();
  const questions = fields.map((f): Question => {
    check(isObject(f),error);
    const { id, type, required } = f;
    check(typeof id === 'string' && /^[a-zA-Z][a-zA-Z0-9_-]{0,59}$/.test(id) &&
      !Object.hasOwn(Object.prototype,id) && !ids.has(id),error);
    ids.add(id);
    check(typeof required === 'boolean' && (type === 'text' || type === 'long' || type === 'date' ||
      type === 'number' || type === 'single' || type === 'multi'),error);
    const label = text(f.label,160,error);
    check(label,error);
    return { id, type, required, label, options: type === 'single' || type === 'multi' ? labels(f.options) : [] };
  });
  check(new Set(questions.map(q => q.label.toLowerCase())).size === questions.length,'Each question needs a unique label.');
  const form: FormConfig = { kind, fields: questions };
  if (kind === 'availability') {
    const rangeError = 'Choose a valid work period of up to 366 days.';
    check(isObject(schedule), rangeError);
    const { from, to } = schedule;
    check(typeof from === 'string' && typeof to === 'string' && validDate(from) && validDate(to) &&
      from <= to && Date.parse(to) - Date.parse(from) <= 365 * 86400000, rangeError);
    form.schedule = { from, to, sites: labels(schedule.sites) };
    if (schedule.teamCHours === true) form.schedule.teamCHours = true;
  }
  return form;
}

export function parseResponse(form: FormConfig, raw: unknown): FormResponse {
  const error = 'Check your answers. The form may have changed.';
  check(isObject(raw), error);
  const input = raw.answers === undefined ? {} : raw.answers;
  check(isObject(input) && Object.keys(input).every(key => form.fields.some(q => q.id === key)),error);
  const result: FormResponse = {};
  const answers: Record<string,string|string[]> = {};
  for (const q of form.fields) {
    const v = input[q.id];
    if (v === undefined || (typeof v === 'string' && !v.trim()) ||
        (q.type === 'multi' && Array.isArray(v) && v.length === 0)) {
      check(!q.required,'Answer all required questions.');
      continue;
    }
    if (q.type === 'multi') {
      check(Array.isArray(v) && v.length <= q.options.length && new Set(v).size === v.length &&
        v.every(option => q.options.includes(option)),error);
      answers[q.id] = q.options.filter(option => v.includes(option));
    } else {
      const value = text(v, q.type === 'long' ? 1000 : 200, error);
      if (q.type === 'number') check(/^-?(?:\d+\.?\d*|\.\d+)$/.test(value) && Number.isFinite(Number(value)),error);
      if (q.type === 'date') check(validDate(value),error);
      if (q.type === 'single') check(q.options.includes(value),error);
      answers[q.id] = value;
    }
  }
  if (form.fields.length) result.answers = answers;
  if (!form.schedule) {
    check(raw.days === undefined && raw.unavailable === undefined,error);
    return result;
  }
  const schedule = form.schedule;
  const { from, to, sites } = schedule;
  const days = raw.days ?? [];
  check(Array.isArray(days) && days.length <= 366 &&
    (raw.unavailable === undefined || typeof raw.unavailable === 'boolean'), error);
  if (raw.unavailable === true) {
    check(days.length === 0,error);
    return { ...result, unavailable: true, days: [] };
  }
  check(days.length > 0,'Select your available days or mark yourself unavailable for the entire period.');
  const seen = new Set<string>();
  result.unavailable = false;
  result.days = days.map(item => {
    check(isObject(item),error);
    const { date,start,end,sites: submittedSites } = item;
    check(typeof date === 'string' && validDate(date) && date >= from && date <= to && !seen.has(date),
      'Select each date only once within this period.');
    seen.add(date);
    check(typeof start === 'string' && typeof end === 'string' && minutes({start,end}) > 0,
      'Check each time range. The end must be later on the same day.');
    // A single location is set by the organiser. Reject conflicting submissions.
    const chosen = sites.length === 1 && (submittedSites === undefined ||
      (Array.isArray(submittedSites) && submittedSites.length === 0)) ? sites : submittedSites;
    check(Array.isArray(chosen) && chosen.length > 0 && chosen.length <= sites.length &&
      new Set(chosen).size === chosen.length && chosen.every(site => sites.includes(site)),
      sites.length === 1 ? 'The work location has changed. Refresh the form and try again.'
        : 'Choose at least one available location for each day.');
    const day: WorkDay = { date,start,end,sites:sites.filter(site => chosen.includes(site)) };
    if (schedule.teamCHours) {
      check(item.lunch === undefined || typeof item.lunch === 'boolean', error);
      day.lunch = lunchMinutes({...day, lunch:item.lunch}, schedule) > 0;
    }
    return day;
  }).sort((a,b) => a.date.localeCompare(b.date));
  return result;
}
