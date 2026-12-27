import { describe, expect, it } from 'vitest';
import { safeNextPath } from './auth.controller.js';

describe('safeNextPath', () => {
  it.each([
    ['/settings', '/settings'],
    ['/learn?x=1', '/learn?x=1'],
    ['https://evil.example', '/learn'],
    ['//evil.example', '/learn'],
    ['/\\evil.example', '/learn'],
    ['settings', '/learn'],
    [undefined, '/learn'],
    [['/a'], '/learn'],
  ])('%j -> %s', (input, expected) => {
    expect(safeNextPath(input)).toBe(expected);
  });
});
