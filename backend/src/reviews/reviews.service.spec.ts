import { BadRequestException } from '@nestjs/common';
import { ReviewsService } from './reviews.service';
import type { PrismaService } from '../prisma/prisma.service';

describe('ReviewsService', () => {
  it('requires catatan when returning evidence for revision', async () => {
    const prismaMock = {} as unknown as PrismaService;
    const service = new ReviewsService(prismaMock);

    await expect(
      service.submitReviews(
        { id_user: 'usr-ang', id_role: 'role-ang', id_unit: null },
        { reviews: [{ id_eviden: 'ev-1', status: 'revisi', catatan: '   ' }] },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('updates status_eviden and saves review in a transaction', async () => {
    const updateMock = jest.fn().mockResolvedValue({});
    const deleteManyMock = jest.fn().mockResolvedValue({});
    const createMock = jest.fn().mockResolvedValue({});

    const prismaMock = {
      evidens: {
        findMany: jest.fn().mockResolvedValue([{ id_eviden: 'ev-1' }]),
      },
      $transaction: jest.fn().mockImplementation(async (cb) =>
        cb({
          evidens: { update: updateMock },
          reviews: { deleteMany: deleteManyMock, create: createMock },
        }),
      ),
    } as unknown as PrismaService;

    const service = new ReviewsService(prismaMock);
    const res = await service.submitReviews(
      { id_user: 'usr-ang', id_role: 'role-ang', id_unit: null },
      {
        reviews: [
          {
            id_eviden: 'ev-1',
            status: 'ok',
            catatan: 'Dokumen lengkap dan sesuai.',
          },
        ],
      },
    );

    expect(res.updated).toBe(1);
    expect(updateMock).toHaveBeenCalledWith({
      where: { id_eviden: 'ev-1' },
      data: { status_eviden: 'a' },
    });
    expect(createMock).toHaveBeenCalledTimes(1);
  });

  it('allows pending status and blocks final status before leader approval', async () => {
    const updateMock = jest.fn().mockResolvedValue({});
    const createMock = jest.fn().mockResolvedValue({});
    const prismaMock = {
      evidens: {
        findMany: jest.fn().mockResolvedValue([
          {
            id_eviden: 'ev-2',
            status_eviden: 'u',
            jadwal_moduls: { periodes: { review_ke: 2 } },
          },
        ]),
      },
      $transaction: jest.fn().mockImplementation(async (cb) =>
        cb({
          evidens: { update: updateMock },
          reviews: { create: createMock },
        }),
      ),
    } as unknown as PrismaService;

    const service = new ReviewsService(prismaMock);
    await expect(
      service.submitReviews(
        { id_user: 'usr-ket', id_role: 'role-ket', id_unit: null },
        { reviews: [{ id_eviden: 'ev-2', status: 'final' }] },
      ),
    ).rejects.toThrow(BadRequestException);

    const res = await service.submitReviews(
      { id_user: 'usr-ang', id_role: 'role-ang', id_unit: null },
      { reviews: [{ id_eviden: 'ev-2', status: 'pending', catatan: 'Tunggu jadwal berikutnya' }] },
    );
    expect(res.updated).toBe(1);
    expect(updateMock).toHaveBeenCalledWith({
      where: { id_eviden: 'ev-2' },
      data: { status_eviden: 't' },
    });
  });
});
