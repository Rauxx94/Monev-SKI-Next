import { BadRequestException } from '@nestjs/common';

export function parseWibDateTime(
  value: string,
  defaultTime = '00:00:00',
): Date {
  const normalized =
    value.length === 10
      ? `${value}T${defaultTime}`
      : value.length === 16
        ? `${value}:00`
        : value;
  const datePart = value.slice(0, 10);
  const calendarDate = new Date(`${datePart}T00:00:00.000Z`);

  if (
    Number.isNaN(calendarDate.getTime()) ||
    calendarDate.toISOString().slice(0, 10) !== datePart
  ) {
    throw new BadRequestException('Tanggal WIB tidak valid.');
  }

  const parsed = new Date(`${normalized}+07:00`);
  if (Number.isNaN(parsed.getTime())) {
    throw new BadRequestException('Waktu WIB tidak valid.');
  }

  return parsed;
}
