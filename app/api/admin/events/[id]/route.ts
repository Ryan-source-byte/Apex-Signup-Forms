import { json, readBody, route } from '@/lib/http';
import { deleteEvent, getDetail, updateEvent } from '@/lib/repository';

export const GET = route(async (_, { id }) => json(await getDetail(id)));
export const DELETE = route(async (_, { id }) => {
  await deleteEvent(id);
  return json({ ok: true });
});
export const PUT = route(async (req, { id }) => json({ event: await updateEvent(id, await readBody(req, 384 * 1024)) }));
