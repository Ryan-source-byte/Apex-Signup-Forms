import { json, readBody, route } from '@/lib/http';
import { updateRegistration, cancelRegistration } from '@/lib/repository';

export const PUT = route(async (req, { id, rid }) => {
  await updateRegistration(id, rid, await readBody(req, 4 * 1024 * 1024));
  return json({ ok: true });
});

export const DELETE = route(async (_, { id, rid }) => {
  await cancelRegistration(id, rid);
  return json({ ok: true });
});
