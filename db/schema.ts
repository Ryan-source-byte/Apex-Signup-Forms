import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

// ISO UTC times have a fixed width, so SQLite comparisons preserve chronological order.
const utcNow = sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`;

export const events = sqliteTable('events', {
  id: text('id').primaryKey().notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  startsAt: text('starts_at').notNull(),
  deadline: text('deadline').notNull(),
  timeZone: text('time_zone').notNull(),
  phoneRegion: text('phone_region').notNull(),
  venue: text('venue').notNull(),
  address: text('address').notNull(),
  preparation: text('preparation').notNull(),
  form: text('form').notNull(),
  revision: integer('revision').notNull().default(1),
  closedAt: text('closed_at'),
  createdAt: text('created_at').notNull().default(utcNow),
}, e => [
  check('events_valid_form', sql`json_valid(${e.form})`),
  check('events_deadline', sql`json_extract(${e.form}, '$.kind') <> 'event' OR ${e.deadline} <= ${e.startsAt}`),
]);

// Receipts live on the registration itself. One atomic write creates or invalidates both.
export const registrations = sqliteTable('registrations', {
  id: text('id').primaryKey().notNull(),
  eventId: text('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  phone: text('phone').notNull(),
  phoneNormalized: text('phone_normalized').notNull(),
  note: text('note').notNull(),
  response: text('response').notNull(),
  createdAt: text('created_at').notNull().default(utcNow),
  cancelledAt: text('cancelled_at'),
  receiptHash: text('receipt_hash'),
  receiptExpires: integer('receipt_expires'),
}, r => [
  check('registrations_valid_response', sql`json_valid(${r.response})`),
  uniqueIndex('registrations_active_phone').on(r.eventId, r.phoneNormalized).where(sql`${r.cancelledAt} IS NULL`),
  uniqueIndex('registrations_receipt').on(r.receiptHash),
  index('registrations_event_created').on(r.eventId, r.createdAt, r.id),
]);

// Operational state is separate from portable event backups.
export const loginAttempts = sqliteTable('login_attempts', {
  bucket: text('bucket').primaryKey().notNull(),
  minute: integer('minute').notNull(),
  attempts: integer('attempts').notNull(),
});

export const submissionWindows = sqliteTable('submission_windows', {
  eventId: text('event_id').primaryKey().notNull().references(() => events.id, { onDelete: 'cascade' }),
  minute: integer('minute').notNull(),
  attempts: integer('attempts').notNull(),
});
