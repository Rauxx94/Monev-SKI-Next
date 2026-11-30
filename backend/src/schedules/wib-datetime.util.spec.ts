import { BadRequestException } from '@nestjs/common';
import { parseWibDateTime } from './wib-datetime.util';

describe('parseWibDateTime', () => {
  it('converts Jakarta local time to the equivalent UTC instant', () => {
    expect(parseWibDateTime('2025-01-15T08:30').toISOString()).toBe(
      '2025-01-15T01:30:00.000Z',
    );
  });

  it('converts date-only strings using the provided WIB default time', () => {
    expect(parseWibDateTime('2025-01-15', '23:59:59').toISOString()).toBe(
      '2025-01-15T16:59:59.000Z',
    );
  });

  it('rejects invalid calendar dates', () => {
    expect(() => parseWibDateTime('2025-02-31T08:30')).toThrow(
      BadRequestException,
    );
  });
});
