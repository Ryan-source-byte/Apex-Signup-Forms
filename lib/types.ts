export type Language = 'en';
export interface EventText {
  title: string;
  description: string;
  venue: string;
  address: string;
  preparation: string;
}
export type FieldKind = 'text' | 'long' | 'number' | 'date' | 'single' | 'multi';
export interface Question {
  id: string;
  label: string;
  type: FieldKind;
  required: boolean;
  options: string[];
}
export interface Schedule { from: string; to: string; sites: string[]; teamCHours?: boolean }
export interface FormConfig {
  kind: 'event' | 'availability' | 'custom';
  fields: Question[];
  schedule?: Schedule;
}
export interface WorkDay { date: string; start: string; end: string; sites: string[]; lunch?: boolean }
export interface FormResponse {
  answers?: Record<string, string | string[]>;
  days?: WorkDay[];
  unavailable?: boolean;
}
export interface EventInput extends EventText {
  form?: FormConfig;
  startsAt: string;
  deadline: string;
  timeZone: string;
  phoneRegion: string;
}
export interface TeamEvent extends EventInput {
  form: FormConfig;
  id: string;
  closedAt: string | null;
  status: 'open' | 'closed' | 'expired';
  count: number;
  phoneRegionLocked: boolean;
}
export type PublicEvent = Omit<TeamEvent, 'count' | 'closedAt' | 'phoneRegionLocked'>;
export interface PersonInput {
  name: string;
  phone: string;
  note?: string;
  response?: FormResponse;
}
export interface Registration extends PersonInput {
  id: string;
  note: string;
  createdAt: string;
}
export interface EventDetail {
  event: TeamEvent;
  registrations: Registration[];
}
export interface AdminSession {
  defaults: { timeZone: string; phoneRegion: string };
}
export class AppError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}
