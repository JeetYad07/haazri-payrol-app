import { expect, test } from 'vitest';
import { clientIp } from '../lib/client-ip.ts';
test('a faked forwarding header does not change the address seen on Render', () => {
  const seen = (fake: string) => clientIp(new Headers({ 'x-forwarded-for': `${fake}, 10.0.0.1`, 'cf-connecting-ip': '198.51.100.7' }), true);
  expect([seen('203.0.113.1'), seen('203.0.113.2')]).toEqual(['198.51.100.7', '198.51.100.7']);
  expect(clientIp(new Headers({ 'x-forwarded-for': '203.0.113.1' }), true)).toBe('unknown');
});
