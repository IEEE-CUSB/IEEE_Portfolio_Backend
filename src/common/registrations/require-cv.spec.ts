import { ForbiddenException } from '@nestjs/common';
import { assertCvIfRequired } from './require-cv';

describe('assertCvIfRequired', () => {
  it('lets anyone register when the event or workshop does not need a CV', () => {
    expect(() =>
      assertCvIfRequired({ requires_cv: false }, { cv_file_key: null }),
    ).not.toThrow();
  });

  it('refuses a user without a CV when one is needed', () => {
    expect(() =>
      assertCvIfRequired({ requires_cv: true }, { cv_file_key: null }),
    ).toThrow(ForbiddenException);
  });

  it('lets a user with a CV register when one is needed', () => {
    expect(() =>
      assertCvIfRequired({ requires_cv: true }, { cv_file_key: 'cvs/a.pdf' }),
    ).not.toThrow();
  });
});
