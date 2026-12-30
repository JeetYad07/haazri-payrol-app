import { expect, test } from 'vitest';
import { COLORS } from '../lib/colors';
const light = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((n, c, i) => n + c * [0.2126, 0.7152, 0.0722][i], 0);
test.each(COLORS)('white text is readable on %s (%s)', (hex) => { expect(1.05 / (light(hex) + 0.05)).toBeGreaterThan(4.5); });
test('no colour is listed twice', () => { expect(new Set(COLORS.map(([v]) => v)).size).toBe(COLORS.length); });
