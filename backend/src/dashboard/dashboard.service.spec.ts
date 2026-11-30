import { DashboardService } from './dashboard.service';
import type { PrismaService } from '../prisma/prisma.service';

describe('DashboardService', () => {
  it('omits progress_metrics for Itjen role (RF-25)', async () => {
    const prismaMock = {
      audit_logs: { findMany: jest.fn().mockResolvedValue([]) },
      evidens: {
        count: jest.fn().mockResolvedValue(5),
        findFirst: jest.fn().mockResolvedValue({ waktu_unggah: new Date() }),
      },
      moduls: { count: jest.fn().mockResolvedValue(2) },
    } as unknown as PrismaService;

    const service = new DashboardService(prismaMock);
    const res = await service.getDashboard({
      id_user: 'usr-itj',
      id_role: 'role-itj',
      id_unit: null,
    });

    expect(res.progress_metrics).toBeNull();
    expect(res.itjen_summary?.total_files).toBe(5);
  });
});
