import { BadRequestException } from '@nestjs/common';
import { ApprovalsService } from './approvals.service';
import type { PrismaService } from '../prisma/prisma.service';

describe('ApprovalsService', () => {
  it('requires catatan_disposisi when leader rejects or requests revision', async () => {
    const prismaMock = {} as unknown as PrismaService;
    const service = new ApprovalsService(prismaMock);

    await expect(
      service.leaderDecision(
        { id_user: 'usr-pim', id_role: 'role-pim', id_unit: null },
        { id_eviden: 'ev-1', keputusan: 'Ditolak', catatan_disposisi: '  ' },
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.leaderDecision(
        { id_user: 'usr-pim', id_role: 'role-pim', id_unit: null },
        { id_eviden: 'ev-1', keputusan: 'Revisi', catatan_disposisi: '' },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('approves evidence back to SKI (status p) when leader chooses Setuju', async () => {
    const updateEvMock = jest.fn().mockResolvedValue({});
    const prismaMock = {
      evidens: {
        findUnique: jest.fn().mockResolvedValue({
          id_eviden: 'ev-1',
          indikators: { id_modul: 'mod-1' },
        }),
      },
      $transaction: jest.fn().mockImplementation(async (cb) =>
        cb({
          evidens: {
            update: updateEvMock,
            count: jest.fn().mockResolvedValue(0),
          },
          reviews: { findFirst: jest.fn(), update: jest.fn() },
          rekomendasi_approvals: { updateMany: jest.fn() },
        }),
      ),
    } as unknown as PrismaService;

    const service = new ApprovalsService(prismaMock);
    const res = await service.leaderDecision(
      { id_user: 'usr-pim', id_role: 'role-pim', id_unit: null },
      { id_eviden: 'ev-1', keputusan: 'Setuju' },
    );

    expect(updateEvMock).toHaveBeenCalledWith({
      where: { id_eviden: 'ev-1' },
      data: { status_eviden: 'p' },
    });
    expect(res.message).toContain('Tim SKI');
  });
});
