import { createHash, randomBytes } from 'node:crypto';

export const receiptKey = 'ct_rsvp';
export const receiptLifetime = 365 * 24 * 60 * 60;
export const makeReceipt = () => randomBytes(32).toString('base64url');
export const receiptHash = (token?: string) => token && /^[\w-]{43}$/.test(token)
  ? createHash('sha256').update(token).digest('hex') : null;

export function setReceipt(response: Response, eventId: string, token: string) {
  // Scope the private receipt to the invitation and its own cancellation endpoint.
  response.headers.append('Set-Cookie', receiptKey + '=' + token +
    '; HttpOnly; Secure; SameSite=Lax; Path=/e/' + eventId.toLowerCase() +
    '; Max-Age=' + (token ? receiptLifetime : 0));
  return response;
}
