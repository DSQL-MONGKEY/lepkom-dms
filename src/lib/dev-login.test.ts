import { describe, expect, it } from 'vitest';
import { isDevLoginAllowed } from './dev-login';

describe('dev login guard', () => {
  it('only allows dev login in development with the explicit flag', () => {
    expect(isDevLoginAllowed('development', true)).toBe(true);
    expect(isDevLoginAllowed('development', false)).toBe(false);
    expect(isDevLoginAllowed('production', true)).toBe(false);
    expect(isDevLoginAllowed('test', true)).toBe(false);
    expect(isDevLoginAllowed(undefined, true)).toBe(false);
  });
});
