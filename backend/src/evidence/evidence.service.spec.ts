import { ForbiddenException } from '@nestjs/common';
import { EvidenceService } from './evidence.service';
import type { PrismaService } from '../prisma/prisma.service';

describe('EvidenceService', () => {
  it('blocks PIC upload when deadline has passed and evidence is not in revision status', async () => {
    const pastDate = new Date(Date.now() - 3600_000);
    const prismaMock = {
      jadwal_moduls: {
        findUnique: jest.fn().mockResolvedValue({
          id_jadwal: 'jdw-1',
          id_modul: 'mod-1',
          is_locked: false,
          tenggat_unggah: pastDate,
        }),
      },
      indikators: {
        findUnique: jest.fn().mockResolvedValue({
          id_indikator: 'ind-1',
          id_modul: 'mod-1',
          moduls: {
            id_modul: 'mod-1',
            id_unit_pic: 'unit-1',
            status_template: 'terbit',
          },
        }),
      },
      evidens: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
    } as unknown as PrismaService;

    const service = new EvidenceService(prismaMock);

    await expect(
      service.uploadEvidence(
        { id_user: 'usr-1', id_role: 'role-pic', id_unit: 'unit-1' },
        {
          id_jadwal: 'jdw-1',
          id_indikator: 'ind-1',
          tipe_eviden: 'link',
          link_url: 'https://drive.google.com/file/d/abc123/view',
        },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('creates a new version row (versi + 1) instead of overwriting on revision upload', async () => {
    const futureDate = new Date(Date.now() + 3600_000);
    const createMock = jest.fn().mockImplementation(({ data }) => ({
      ...data,
      waktu_unggah: new Date(),
    }));
    const prismaMock = {
      jadwal_moduls: {
        findUnique: jest.fn().mockResolvedValue({
          id_jadwal: 'jdw-1',
          id_modul: 'mod-1',
          is_locked: false,
          tenggat_unggah: futureDate,
        }),
      },
      indikators: {
        findUnique: jest.fn().mockResolvedValue({
          id_indikator: 'ind-1',
          id_modul: 'mod-1',
          moduls: {
            id_modul: 'mod-1',
            id_unit_pic: 'unit-1',
            status_template: 'terbit',
          },
        }),
      },
      evidens: {
        findFirst: jest.fn().mockResolvedValue({
          id_eviden: 'ev-1',
          versi: 2,
          status_eviden: 'r',
        }),
        create: createMock,
      },
    } as unknown as PrismaService;

    const service = new EvidenceService(prismaMock);
    const result = await service.uploadEvidence(
      { id_user: 'usr-1', id_role: 'role-pic', id_unit: 'unit-1' },
      {
        id_jadwal: 'jdw-1',
        id_indikator: 'ind-1',
        tipe_eviden: 'link',
        link_url: 'https://drive.google.com/file/d/rev3/view',
        link_title: 'Perbaikan v3',
      },
    );

    expect(createMock).toHaveBeenCalledTimes(1);
    expect(result.versi).toBe(3);
    expect(result.status_eviden).toBe('u');
  });
});
