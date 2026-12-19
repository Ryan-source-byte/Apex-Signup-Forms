import { json, readBody, route } from '@/lib/http';
import { checkSubmissionRate, register } from '@/lib/repository';
import { setReceipt } from '@/lib/receipt';

export const POST = route(async (req, { id }) => {
  await checkSubmissionRate(id);
  const receipt = await register(id, await readBody(req, 4 * 1024 * 1024));
  return setReceipt(json({ ok: true }, 201), id, receipt);
}, 'public');
