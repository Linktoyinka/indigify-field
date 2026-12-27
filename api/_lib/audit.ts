import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

/**
 * Before and after values in the audit trail are stored encrypted (AES-256-GCM), so a copy
 * of the history on its own reveals nothing. Only the audit endpoint decrypts them, and only
 * for people who hold audit.view. In production the key would come from a key service, one per Nation.
 */
const key = createHash('sha256').update(process.env.AUDIT_KEY ?? 'indigify-field-demo-key').digest();

export function seal(value: unknown): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString('base64url')).join('.');
}

export function open(sealed: string): unknown {
  const [iv, tag, data] = sealed.split('.').map((p) => Buffer.from(p, 'base64url'));
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return JSON.parse(Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8'));
}
