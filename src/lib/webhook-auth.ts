import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

/** Constant-time string comparison; hashing first avoids leaking the length. */
export function isSecretMatch(received: string | null, expected: string): boolean {
  if (!received) return false;
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(received), digest(expected));
}

/** Verifies Meta's X-Hub-Signature-256 header against the raw request body. */
export function isValidMetaSignature(rawBody: Buffer, header: string | null, appSecret: string): boolean {
  const expected = `sha256=${createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;
  return isSecretMatch(header, expected);
}
