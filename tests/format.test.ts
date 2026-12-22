import { expect, it } from 'vitest';
import { duration, euro, num, realTime } from '../src/core/format';
import { AGE_OF_UNIVERSE_MIN } from '../src/core/content';

it('rounds across tiers and keeps English and French units distinct', () => {
  expect(num(999500, 'en')).toBe('1.00\u00a0M');
  expect(num(1.23e9, 'fr')).toBe('1,23\u00a0Md');
  expect(num(1.23e9, 'en')).toBe('1.23\u00a0B');
  expect(num(1.23e100, 'fr')).toBe('1,23e100');
  expect(euro(4.5, 'fr')).toBe('4,5\u00a0€');
  expect(euro(4.5, 'en')).toBe('€4.5');
});
it('distinguishes actual elapsed time from wasted minutes up to the Big Bang', () => {
  expect(realTime(59.99)).toBe('59 s');
  expect(realTime(60)).toBe('1 min');
  expect(realTime(11100)).toBe('3 h 05');
  expect(duration(60, 'fr')).toBe('1 heure');
  expect(duration(2 * 1440, 'en')).toBe('2 days');
  expect(duration(AGE_OF_UNIVERSE_MIN, 'fr')).toBe("13,8\u00a0Md d'années");
  expect(duration(AGE_OF_UNIVERSE_MIN, 'en')).toBe('13.8\u00a0B years');
});
