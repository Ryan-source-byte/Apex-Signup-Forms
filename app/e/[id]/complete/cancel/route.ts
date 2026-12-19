import { json, readBody, route } from '@/lib/http';
import { receiptKey, setReceipt } from '@/lib/receipt';
import { cancelMyRegistration } from '@/lib/repository';

export const POST = route(async (req, { id }) => {
  const { registrationId } = await readBody<{ registrationId: string }>(req);
  await cancelMyRegistration(id, registrationId, req.cookies.get(receiptKey)?.value);
  return setReceipt(json({ ok: true }), id, '');
}, 'public');
