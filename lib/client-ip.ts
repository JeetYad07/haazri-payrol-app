/**
 * The visitor's address, for limiting password guesses. Visitors can put anything in x-forwarded-for and Render
 * passes it on, so online only the address that Cloudflare (in front of Render) sets is used.
 */
export function clientIp(headers: { get(name: string): string | null }, onRender = process.env.RENDER === 'true') {
  if (onRender) return headers.get('cf-connecting-ip')?.trim() || 'unknown';
  return headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
}
