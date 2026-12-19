import { isSupportedCountry, parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js/max';
import { DateTime, IANAZone } from 'luxon';
import { getDatabase } from './db';
import { parseForm, parseResponse, plainForm } from './forms';
import type { FormConfig } from './types';
import { makeReceipt, receiptHash, receiptLifetime } from './receipt';
import { AppError, type FormResponse, type EventDetail, type EventInput, type PersonInput, type Registration, type TeamEvent } from './types';

function field(value: unknown, label: string, max: number, optional = false): string {
  if (value === undefined && optional) return '';
  if (typeof value !== 'string' || value.includes('\0')) throw new AppError(`Check the ${label}.`);
  const text = value.trim();
  if (!text && !optional) throw new AppError(`Please enter the ${label}.`);
  if (text.length > max && [...text].length > max) throw new AppError(`The ${label} cannot exceed ${max} characters.`);
  return text;
}

function localDate(value: unknown, label: string, zone: string): Date {
  const text = field(value, label, 16);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text)) throw new AppError(`Check the ${label}.`);
  const local = DateTime.fromISO(text, { zone });
  // Reject missing or ambiguous wall times during daylight saving transitions.
  if (!local.isValid || local.year < 1 || local.toFormat("yyyy-MM-dd'T'HH:mm") !== text ||
      local.getPossibleOffsets().length !== 1) {
    throw new AppError(`Check the ${label} in the selected time zone.`);
  }
  return local.toJSDate();
}

function eventFields(input: EventInput) {
  const form = input?.form === undefined ? plainForm : parseForm(input.form);
  const title = field(input?.title, 'event name', 80);
  const description = field(input.description, 'description', 1000, true);
  const venue = field(input.venue, 'venue', 120, form.kind !== 'event');
  const address = field(input.address, 'address', 300, true);
  const preparation = field(input.preparation, 'instructions', 1500, true);
  const zone = field(input.timeZone, 'time zone', 100);
  if (!IANAZone.isValidZone(zone)) throw new AppError('Choose a valid time zone.');
  const region = field(input.phoneRegion, 'phone region', 2).toUpperCase();
  if (!/^[A-Z]{2}$/.test(region) || !isSupportedCountry(region)) throw new AppError('Choose a valid phone region.');
  const deadline = localDate(input.deadline, 'deadline', zone);
  const start = form.schedule ? localDate(form.schedule.from + 'T00:00', 'first work date', zone)
    : form.kind === 'custom' ? deadline : localDate(input.startsAt, 'event time', zone);
  if (form.schedule) {
    if (input.deadline.slice(0,10) > form.schedule.to) throw new AppError('Submissions must close by the last work date.');
  } else if (deadline > start) throw new AppError('Registration must close by the event start time.');
  return { form, region, values: [title, description, start.toISOString(), deadline.toISOString(), zone, region, venue, address, preparation, JSON.stringify(form)] };
}

function personFields(input: PersonInput, region: string) {
  const name = field(input?.name, 'name', 50);
  const phone = field(input.phone, 'phone number', 32);
  const text = phone.normalize('NFKC');
  const parsed = /^\+?[0-9 ().-]+$/.test(text)
    ? parsePhoneNumberFromString(text, { defaultCountry: region as CountryCode, extract: false })
    : undefined;
  if (!parsed?.isValid() || parsed.number.length > 16) {
    throw new AppError('Enter a valid phone number. Include the country code for an overseas number.');
  }
  const note = input.note === undefined ? null : field(input.note, 'note', 500, true);
  return { name, phone, normalized: parsed.number, note };
}


const now = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";
const missingEvent = () => new AppError('Event not found.', 404);
const missingRegistration = () => new AppError('Registration not found.', 404);
const eventChanged = () => new AppError('The event changed. Refresh this page and try again.', 409);
const duplicate = () => new AppError('This number has already been used for this event. Contact the organiser to make a correction.', 409);

function checked(value: string, registration = false) {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)) {
    throw registration ? missingRegistration() : missingEvent();
  }
  return value.toLowerCase();
}

// Form structure locks on the first submission, so location indices stay stable.
// This keeps a 366-day response with long location names below the D1 row limit.
function encodeResponse(form: FormConfig, raw: unknown): string {
  const data = parseResponse(form, raw === undefined ? {} : raw);
  const sites = form.schedule?.sites;
  if (!sites || !data.days) return JSON.stringify(data);
  return JSON.stringify({ ...data, days: data.days.map(d => ({ ...d, sites: d.sites.map(s => sites.indexOf(s)) })) });
}

function decodeResponse(form: FormConfig, raw: string): FormResponse {
  const data = JSON.parse(raw) as FormResponse;
  const sites = form.schedule?.sites;
  if (sites && data.days) {
    for (const day of data.days) day.sites = day.sites.map(i => sites[Number(i)]);
  }
  return data;
}

type EventRow = Omit<TeamEvent, 'form' | 'phoneRegionLocked'> & { form: string; phoneRegionLocked: number; revision: number; createdAt: string };
type RegistrationRow = Omit<Registration, 'response'> & { response: string };

const eventQuery = `
  SELECT e.id, e.title, e.description, e.starts_at AS startsAt, e.deadline,
         e.time_zone AS timeZone, e.phone_region AS phoneRegion, e.venue,
         e.address, e.preparation, e.form, e.closed_at AS closedAt, e.revision, e.created_at AS createdAt,
         CASE WHEN e.closed_at IS NOT NULL THEN 'closed'
              WHEN e.deadline <= ` + now + ` THEN 'expired'
              ELSE 'open' END AS status,
         EXISTS (SELECT 1 FROM registrations r WHERE r.event_id = e.id) AS phoneRegionLocked,
         (SELECT count(*) FROM registrations r
           WHERE r.event_id = e.id AND r.cancelled_at IS NULL) AS count
    FROM events e`;
const registrationQuery = `SELECT r.id, r.name, r.phone, r.note, r.response, r.created_at AS createdAt`;

function eventFromRow(row: EventRow | undefined | null): TeamEvent {
  if (!row) throw missingEvent();
  const { revision, createdAt, ...visible } = row;
  return { ...visible, form: JSON.parse(row.form), phoneRegionLocked: !!row.phoneRegionLocked };
}

function registrationFromRow(row: RegistrationRow, form: FormConfig): Registration {
  const { id, name, phone, note, createdAt } = row;
  return { id, name, phone, note, createdAt, response: decodeResponse(form, row.response) };
}

async function readEvent(id: string) {
  const row = await getDatabase().prepare(eventQuery + ' WHERE e.id = ?').bind(checked(id)).first<EventRow>();
  if (!row) throw missingEvent();
  return row;
}

export async function getEvent(id: string) {
  return eventFromRow(await readEvent(id));
}

export async function listEvents() {
  const rows = await getDatabase().prepare(eventQuery + ' ORDER BY e.starts_at DESC, e.created_at DESC').all<EventRow>();
  return rows.results.map(eventFromRow);
}

export async function getDetail(id: string): Promise<EventDetail> {
  id = checked(id);
  const db = getDatabase();
  // Both selects run in one D1 transaction so counts and export rows agree.
  const [events, registrations] = await db.batch([
    db.prepare(eventQuery + ' WHERE e.id = ?').bind(id),
    db.prepare(registrationQuery + ' FROM registrations r WHERE r.event_id = ? AND r.cancelled_at IS NULL ORDER BY r.created_at,r.id').bind(id),
  ]);
  const event = eventFromRow(events.results[0] as EventRow);
  return { event, registrations: registrations.results.map(r => registrationFromRow(r as RegistrationRow, event.form)) };
}

const eventColumns = 'title,description,starts_at,deadline,time_zone,phone_region,venue,address,preparation,form';
const eventValues = '?,?,?,?,?,?,?,?,?,?';

export async function createEvent(input: EventInput): Promise<TeamEvent> {
  const { values } = eventFields(input);
  const db = getDatabase();
  const id = crypto.randomUUID();
  const [, result] = await db.batch([
    db.prepare('INSERT INTO events (id,' + eventColumns + ') VALUES (?,' + eventValues + ')').bind(id, ...values),
    db.prepare(eventQuery + ' WHERE e.id=?').bind(id),
  ]);
  return eventFromRow(result.results[0] as EventRow);
}

export async function updateEvent(id: string, input: EventInput): Promise<TeamEvent> {
  const current = await readEvent(id);
  const { form, region, values } = eventFields({ ...input, form: input.form === undefined ? JSON.parse(current.form) : input.form });
  const structural = JSON.stringify(form) !== current.form || (form.schedule && input.timeZone !== current.timeZone);
  const locked = !!structural || current.phoneRegion !== region;
  const db = getDatabase();
  const [write, result] = await db.batch([
    db.prepare('UPDATE events SET (' + eventColumns + ')=(' + eventValues + `), revision=revision+1
        WHERE id=? AND revision=? AND (?=0 OR NOT EXISTS
          (SELECT 1 FROM registrations WHERE event_id=events.id))`)
      .bind(...values, current.id, current.revision, Number(locked)),
    db.prepare(eventQuery + ' WHERE e.id=?').bind(current.id),
  ]);
  const event = eventFromRow(result.results[0] as EventRow);
  if (!write.meta.changes) {
    if (locked && event.phoneRegionLocked) {
      throw new AppError('Responses already exist. Duplicate the event to change the form or phone region.', 409);
    }
    throw eventChanged();
  }
  return event;
}

export async function deleteEvent(id: string) {
  // The foreign key cascades to active and cancelled records and their receipts.
  const result = await getDatabase().prepare('DELETE FROM events WHERE id=?').bind(checked(id)).run();
  if (!result.meta.changes) throw missingEvent();
}

export async function closeEvent(id: string): Promise<TeamEvent> {
  id = checked(id);
  const db = getDatabase();
  const [, result] = await db.batch([
    db.prepare('UPDATE events SET closed_at=' + now + ', revision=revision+1 WHERE id=? AND closed_at IS NULL').bind(id),
    db.prepare(eventQuery + ' WHERE e.id=?').bind(id),
  ]);
  return eventFromRow(result.results[0] as EventRow);
}


const registrationColumns = 'id,event_id,name,phone,phone_normalized,note,response';

// Cap bursts across Workers without collecting IP addresses or fingerprinting.
// An invalid URL cannot allocate a row. Each live invitation uses at most one.
export async function checkSubmissionRate(eventId: string) {
  const result = await getDatabase().prepare(`
    INSERT INTO submission_windows (event_id, minute, attempts)
    SELECT id, unixepoch()/60, 1 FROM events WHERE id=?
    ON CONFLICT(event_id) DO UPDATE SET
      attempts=CASE WHEN minute=excluded.minute THEN attempts+1 ELSE 1 END,
      minute=excluded.minute
    WHERE minute<>excluded.minute OR attempts<120
    RETURNING attempts`).bind(checked(eventId)).first();
  if (!result) {
    await readEvent(eventId);
    throw new AppError('This form is busy. Please try again in one minute.', 429);
  }
}

export async function register(eventId: string, input: PersonInput): Promise<string> {
  const row = await readEvent(eventId);
  const { name, phone, normalized, note } = personFields(input, row.phoneRegion);
  const response = encodeResponse(JSON.parse(row.form), input.response);
  const token = makeReceipt();
  // A single guarded statement writes both response and receipt, enforcing
  // the deadline, open state and form revision at the time of insertion.
  const result = await getDatabase().prepare(
    'INSERT INTO registrations (' + registrationColumns + `,receipt_hash,receipt_expires)
      SELECT ?, id, ?, ?, ?, ?, ?, ?, unixepoch()+? FROM events
      WHERE id=? AND revision=? AND closed_at IS NULL AND deadline>` + now +
    ' ON CONFLICT(event_id,phone_normalized) WHERE cancelled_at IS NULL DO NOTHING')
    .bind(crypto.randomUUID(), name, phone, normalized, note ?? '', response,
      receiptHash(token), receiptLifetime, row.id, row.revision).run();
  if (!result.meta.changes) {
    const current = await readEvent(row.id);
    if (current.status === 'closed') throw new AppError('This form has been closed.', 409);
    if (current.status === 'expired') throw new AppError('The submission deadline has passed.', 409);
    if (current.revision !== row.revision) throw eventChanged();
    throw duplicate();
  }
  return token;
}

export async function getMyRegistration(eventId: string, token?: string): Promise<Registration | null> {
  const hash = receiptHash(token);
  if (!hash) return null;
  const row = await getDatabase().prepare(registrationQuery + `, e.form
      FROM registrations r JOIN events e ON e.id=r.event_id
      WHERE r.event_id=? AND r.receipt_hash=? AND r.receipt_expires>unixepoch()
        AND r.cancelled_at IS NULL`)
    .bind(checked(eventId), hash).first<RegistrationRow & { form:string }>();
  return row ? registrationFromRow(row, JSON.parse(row.form)) : null;
}

export async function updateRegistration(eventId: string, registrationId: string, input: PersonInput) {
  const event = await readEvent(eventId);
  const { name, phone, normalized, note } = personFields(input, event.phoneRegion);
  const response = input.response === undefined ? null : encodeResponse(JSON.parse(event.form), input.response);
  try {
    const result = await getDatabase().prepare(`UPDATE registrations SET
      name=?, phone=?, phone_normalized=?, note=COALESCE(?,note), response=COALESCE(?,response)
      WHERE event_id=? AND id=? AND cancelled_at IS NULL`)
      .bind(name, phone, normalized, note, response, event.id, checked(registrationId, true)).run();
    if (!result.meta.changes) throw missingRegistration();
  } catch (error) {
    if (error instanceof Error && error.message.includes('UNIQUE constraint failed')) throw duplicate();
    throw error;
  }
}

export async function cancelRegistration(eventId: string, registrationId: string) {
  return cancel(eventId, registrationId, { admin: true });
}

export async function cancelMyRegistration(eventId: string, registrationId: string, token?: string) {
  const hash = receiptHash(token);
  if (!hash) throw missingRegistration();
  return cancel(eventId, registrationId, { admin: false, hash });
}

async function cancel(eventId: string, registrationId: string, access: { admin: true } | { admin: false; hash: string }) {
  // A stale tab must never be able to cancel a later re-registration.
  const result = await getDatabase().prepare(
    'UPDATE registrations SET cancelled_at=' + now + `, receipt_hash=NULL, receipt_expires=NULL
      WHERE event_id=? AND id=? AND cancelled_at IS NULL` +
    (access.admin ? '' : ' AND receipt_hash=? AND receipt_expires>unixepoch()'))
    .bind(checked(eventId), checked(registrationId,true), ...(access.admin ? [] : [access.hash])).run();
  if (!result.meta.changes) throw missingRegistration();
}


const backupFormat = 'team-c-sites/v1';
type SavedEvent = TeamEvent & { createdAt: string };
type SavedRegistration = Registration & { eventId: string; cancelledAt: string | null };

export async function exportBackup() {
  const db = getDatabase();
  // Preserve cancelled rows and submission history, never live browser credentials.
  const [events, registrations] = await db.batch([
    db.prepare(eventQuery + ' ORDER BY e.created_at,e.id'),
    db.prepare(registrationQuery + ', r.event_id AS eventId, r.cancelled_at AS cancelledAt FROM registrations r ORDER BY r.created_at,r.id'),
  ]);
  const forms = new Map<string, FormConfig>();
  const allEvents = (events.results as EventRow[]).map(row => {
    const e = eventFromRow(row);
    forms.set(e.id,e.form);
    return { ...e, createdAt: row.createdAt };
  });
  const allRegistrations = (registrations.results as (RegistrationRow & Pick<SavedRegistration,'eventId'|'cancelledAt'>)[])
    .map(row => ({ ...registrationFromRow(row, forms.get(row.eventId)!), eventId: row.eventId, cancelledAt: row.cancelledAt }));
  return { format: backupFormat, createdAt: new Date().toISOString(), events: allEvents, registrations: allRegistrations };
}

function invalidBackup() {
  return new AppError('This backup is incomplete or invalid. Select a Team C JSON backup.');
}

function timestamp(value: string) {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value)) ||
      new Date(value).toISOString() !== value) throw invalidBackup();
  return value;
}

// Keep individual parameters under D1's limit and use one statement per group.
// D1 executes the whole batch atomically, including the empty-database check.
function groups(rows: (string|null)[][]) {
  const batches: string[] = [];
  let parts: string[] = [], bytes = 2;
  const encoder = new TextEncoder();
  for (const row of rows) {
    const json = JSON.stringify(row);
    const size = encoder.encode(json).byteLength + 1;
    if (bytes + size > 1_800_000 && parts.length) {
      batches.push('[' + parts.join(',') + ']');
      parts = [];
      bytes = 2;
    }
    if (size > 1_800_000) throw invalidBackup();
    parts.push(json);
    bytes += size;
  }
  if (parts.length) batches.push('[' + parts.join(',') + ']');
  return batches;
}

export async function restoreBackup(data: unknown) {
  const db = getDatabase();
  const backup = data as { format: string; events: SavedEvent[]; registrations: SavedRegistration[] };
  if (backup?.format !== backupFormat || !Array.isArray(backup.events) || !Array.isArray(backup.registrations)) {
    throw invalidBackup();
  }
  const notEmpty = () => new AppError('Restore is only available when there are no events. Nothing was overwritten.', 409);
  if (await db.prepare('SELECT 1 FROM events LIMIT 1').first()) throw notEmpty();
  const configs = new Map<string, { region: string; form: FormConfig }>();
  const statements: D1PreparedStatement[] = [];
  try {
    const events = backup.events.map(e => {
      const id = checked(e.id);
      if (configs.has(id)) throw invalidBackup();
      const local = (date: string) =>
        DateTime.fromISO(timestamp(date), { zone:e.timeZone }).toFormat("yyyy-MM-dd'T'HH:mm");
      const { form, region, values } = eventFields({ ...e, startsAt:local(e.startsAt), deadline:local(e.deadline) });
      if (values[2] !== e.startsAt || values[3] !== e.deadline) throw invalidBackup();
      configs.set(id, { region, form });
      return [id, ...values, e.closedAt === null ? null : timestamp(e.closedAt), timestamp(e.createdAt)];
    });
    const rows = backup.registrations.map(r => {
      const eventId = checked(r.eventId);
      const config = configs.get(eventId);
      if (!config) throw invalidBackup();
      const { name, phone, normalized, note } = personFields(r, config.region);
      return [checked(r.id,true), eventId, name, phone, normalized, note ?? '',
        encodeResponse(config.form,r.response), timestamp(r.createdAt), r.cancelledAt === null ? null : timestamp(r.cancelledAt)];
    });
    const columns = (n:number) => Array.from({length:n}, (_,i) => "json_extract(value,'$[" + i + "]')").join(',');
    // If another write raced the preflight check, a duplicate primary key rolls
    // back this transaction before any imported rows can enter the live dataset.
    statements.push(db.prepare('INSERT INTO events SELECT * FROM events LIMIT 1'));
    for (const chunk of groups(events)) {
      statements.push(db.prepare('INSERT INTO events (id,' + eventColumns + ',closed_at,created_at) SELECT ' +
        columns(13) + ' FROM json_each(?)').bind(chunk));
    }
    for (const chunk of groups(rows)) {
      statements.push(db.prepare('INSERT INTO registrations (' + registrationColumns + ',created_at,cancelled_at) SELECT ' +
        columns(9) + ' FROM json_each(?)').bind(chunk));
    }
  } catch {
    throw invalidBackup();
  }
  try {
    await db.batch(statements);
  } catch (error) {
    if (await db.prepare('SELECT 1 FROM events LIMIT 1').first()) throw notEmpty();
    if (error instanceof Error && /constraint failed/i.test(error.message)) throw invalidBackup();
    throw error;
  }
  return { events: backup.events.length, registrations: backup.registrations.length };
}

