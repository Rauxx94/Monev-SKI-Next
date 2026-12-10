import { ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface DashboardRequestUser {
  id_user: string;
  id_role: string;
  id_unit: string | null;
}

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboard(user: DashboardRequestUser) {
    if (user.id_role === 'role-pic' && !user.id_unit) {
      throw new ForbiddenException('Akun PIC belum terhubung ke unit kerja.');
    }

    const recentAudit = await this.prisma.audit_logs.findMany({
      where: {
        NOT: [
          { jenis_aksi: { contains: 'login', mode: 'insensitive' } },
          { jenis_aksi: { contains: 'logout', mode: 'insensitive' } },
        ],
      },
      include: { users: { select: { nama_lengkap: true } } },
      orderBy: { timestamp_aktivitas: 'desc' },
      take: 15,
    });

    const activityLogs = recentAudit.map((log) => ({
      id_log: log.id_log,
      nama_lengkap: log.users.nama_lengkap,
      role_saat_aksi: log.role_saat_aksi,
      jenis_aksi: log.jenis_aksi,
      objek_target: log.objek_target,
      timestamp_aktivitas: log.timestamp_aktivitas?.toISOString() ?? null,
    }));

    // RF-25: Peran Itjen tidak menerima informasi/metrik progres pada dashboard
    if (user.id_role === 'role-itj') {
      const [totalFiles, modulesWithEvidence, latestUpload] = await Promise.all([
        this.prisma.evidens.count({ where: { status_eviden: { not: 'n' } } }),
        this.prisma.moduls.count({
          where: {
            indikators: { some: { evidens: { some: {} } } },
          },
        }),
        this.prisma.evidens.findFirst({
          where: { status_eviden: { not: 'n' } },
          orderBy: { waktu_unggah: 'desc' },
          select: { waktu_unggah: true },
        }),
      ]);

      return {
        role: user.id_role,
        itjen_summary: {
          total_files: totalFiles,
          modules_with_evidence: modulesWithEvidence,
          latest_upload_at: latestUpload?.waktu_unggah?.toISOString() ?? null,
        },
        progress_metrics: null,
        activity_logs: activityLogs,
      };
    }

    const isPic = user.id_role === 'role-pic';
    const moduls = await this.prisma.moduls.findMany({
      where: {
        status_template: 'terbit',
        jadwal_moduls: { some: {} },
        ...(isPic && user.id_unit ? { id_unit_pic: user.id_unit } : {}),
      },
      include: {
        units: { select: { id_unit: true, nama_unit: true } },
        indikators: { select: { id_indikator: true } },
        jadwal_moduls: {
          include: {
            periodes: { select: { nama_periode: true, siklus: true, tahun: true } },
          },
          orderBy: { tenggat_unggah: 'desc' },
          take: 1,
        },
      },
      orderBy: { nama_modul: 'asc' },
    });

    const moduleIds = moduls.map((m) => m.id_modul);
    const allEvidens =
      moduleIds.length > 0
        ? await this.prisma.evidens.findMany({
            where: {
              indikators: { id_modul: { in: moduleIds } },
              status_eviden: { not: 'n' },
            },
            orderBy: [{ versi: 'desc' }, { waktu_unggah: 'desc' }],
          })
        : [];

    const latestByPair = new Map<string, (typeof allEvidens)[number]>();
    for (const ev of allEvidens) {
      const key = `${ev.id_jadwal}::${ev.id_indikator}`;
      if (!latestByPair.has(key)) {
        latestByPair.set(key, ev);
      }
    }
    const latestEvidens = Array.from(latestByPair.values());

    const totalIndicators = moduls.reduce(
      (sum, m) => sum + m.indikators.length,
      0,
    );
    const fulfilledIndicators = moduls.reduce((sum, m) => {
      const schId = m.jadwal_moduls[0]?.id_jadwal;
      return (
        sum +
        m.indikators.filter((ind) => {
          const ev = schId
            ? latestByPair.get(`${schId}::${ind.id_indikator}`)
            : undefined;
          return (
            ev &&
            ev.status_eviden !== 'n' &&
            ev.status_eviden !== 'r' &&
            ev.status_eviden !== 't'
          );
        }).length
      );
    }, 0);

    const revisionCount = latestEvidens.filter(
      (ev) => ev.status_eviden === 'r',
    ).length;
    const queueReviewCount = latestEvidens.filter(
      (ev) => ev.status_eviden === 'u',
    ).length;
    const verifiedCount = latestEvidens.filter((ev) =>
      ['o', 'a', 'p', 'f', 's'].includes(ev.status_eviden ?? 'u'),
    ).length;

    const now = Date.now();
    let overdueCount = 0;
    let earliestDeadline: string | null = null;
    let earliestModuleId: string | null = null;

    const moduleProgress = moduls.map((m) => {
      const sch = m.jadwal_moduls[0] ?? null;
      const total = m.indikators.length;
      const done = m.indikators.filter((ind) => {
        const ev = sch ? latestByPair.get(`${sch.id_jadwal}::${ind.id_indikator}`) : undefined;
        return (
          ev &&
          ev.status_eviden !== 'n' &&
          ev.status_eviden !== 'r' &&
          ev.status_eviden !== 't'
        );
      }).length;
      const pct = total > 0 ? Math.round((done / total) * 100) : 0;

      if (sch) {
        const deadlineMs = sch.tenggat_unggah.getTime();
        if (deadlineMs >= now) {
          if (
            !earliestDeadline ||
            deadlineMs < new Date(earliestDeadline).getTime()
          ) {
            earliestDeadline = sch.tenggat_unggah.toISOString();
            earliestModuleId = m.id_modul;
          }
        } else if (done < total || total === 0) {
          overdueCount++;
        }
      }

      return {
        id_modul: m.id_modul,
        nama_modul: m.nama_modul,
        id_unit: m.units.id_unit,
        nama_unit: m.units.nama_unit,
        total_indikator: total,
        terpenuhi: done,
        pct,
        tenggat_unggah: sch?.tenggat_unggah.toISOString() ?? null,
        nama_periode: sch?.periodes?.nama_periode ?? null,
      };
    });

    const totalUnits = isPic
      ? 1
      : await this.prisma.units.count();

    return {
      role: user.id_role,
      itjen_summary: null,
      progress_metrics: {
        active_modules_count: moduls.length,
        total_units: totalUnits,
        total_indicators: totalIndicators,
        fulfilled_indicators: fulfilledIndicators,
        completion_pct:
          totalIndicators > 0
            ? Math.round((fulfilledIndicators / totalIndicators) * 100)
            : 0,
        revision_count: revisionCount,
        queue_review_count: queueReviewCount,
        verified_count: verifiedCount,
        overdue_count: overdueCount,
        earliest_deadline: earliestDeadline,
        earliest_module_id: earliestModuleId,
        modules: moduleProgress,
      },
      activity_logs: activityLogs,
    };
  }

  async getNotifications(user: DashboardRequestUser) {
    if (user.id_role === 'role-pic' && !user.id_unit) {
      throw new ForbiddenException('Akun PIC belum terhubung ke unit kerja.');
    }

    // RF-25: Peran Itjen tidak menerima metrik progres atau antrean review/approval
    if (user.id_role === 'role-itj') {
      return {
        pending_review_count: 0,
        pending_deferred_count: 0,
        pending_approval_count: 0,
        pending_revision_count: 0,
        unuploaded_count: 0,
        upload_action_count: 0,
        upcoming_deadline_count: 0,
        upcoming_deadlines: [],
      };
    }

    const isPic = user.id_role === 'role-pic';
    const moduls = await this.prisma.moduls.findMany({
      where: {
        status_template: 'terbit',
        jadwal_moduls: { some: {} },
        ...(isPic && user.id_unit ? { id_unit_pic: user.id_unit } : {}),
      },
      include: {
        units: { select: { id_unit: true, nama_unit: true } },
        indikators: { select: { id_indikator: true } },
        jadwal_moduls: {
          include: {
            periodes: { select: { nama_periode: true, siklus: true, tahun: true } },
          },
          orderBy: { tenggat_unggah: 'desc' },
          take: 1,
        },
      },
      orderBy: { nama_modul: 'asc' },
    });

    const moduleIds = moduls.map((m) => m.id_modul);
    const allEvidens =
      moduleIds.length > 0
        ? await this.prisma.evidens.findMany({
            where: {
              indikators: { id_modul: { in: moduleIds } },
              status_eviden: { not: 'n' },
            },
            orderBy: [{ versi: 'desc' }, { waktu_unggah: 'desc' }],
          })
        : [];

    const latestByPair = new Map<string, (typeof allEvidens)[number]>();
    for (const ev of allEvidens) {
      const key = `${ev.id_jadwal}::${ev.id_indikator}`;
      if (!latestByPair.has(key)) {
        latestByPair.set(key, ev);
      }
    }
    const latestEvidens = Array.from(latestByPair.values());
    const evByPair = latestByPair;

    const pendingDeferredCount = latestEvidens.filter(
      (ev) => ev.status_eviden === 't',
    ).length;

    const pendingReviewCount =
      latestEvidens.filter(
        (ev) => ev.status_eviden === 'u' || ev.status_eviden === 'p',
      ).length + pendingDeferredCount;

    const pendingKetuaCount = latestEvidens.filter(
      (ev) => ev.status_eviden === 'o',
    ).length;

    const pendingPimpinanCount = latestEvidens.filter(
      (ev) => ev.status_eviden === 'a',
    ).length;

    const pendingApprovalCount =
      user.id_role === 'role-ket'
        ? pendingKetuaCount
        : user.id_role === 'role-pim'
          ? pendingPimpinanCount
          : user.id_role === 'role-adm'
            ? pendingKetuaCount + pendingPimpinanCount
            : 0;

    const pendingRevisionCount = latestEvidens.filter(
      (ev) => ev.status_eviden === 'r',
    ).length;

    let unuploadedCount = 0;
    const now = Date.now();
    const deadlines: Array<{
      id_modul: string;
      nama_modul: string;
      nama_unit: string;
      nama_periode: string;
      tenggat_unggah: string;
      days_left: number;
      is_overdue: boolean;
      is_locked: boolean;
      done_count: number;
      total_count: number;
      pending_count: number;
    }> = [];

    for (const m of moduls) {
      const sch = m.jadwal_moduls[0] ?? null;
      if (!sch) continue;

      const total = m.indikators.length;
      let done = 0;
      for (const ind of m.indikators) {
        const ev = evByPair.get(`${sch.id_jadwal}::${ind.id_indikator}`);
        if (ev && ev.status_eviden !== 'n' && ev.status_eviden !== 'r') {
          done += 1;
        } else if (!ev) {
          unuploadedCount += 1;
        }
      }

      const pending = Math.max(0, total - done);
      const deadlineMs = sch.tenggat_unggah.getTime();
      const daysLeft = Math.ceil((deadlineMs - now) / (1000 * 60 * 60 * 24));
      const isOverdue = deadlineMs < now;

      if (pending > 0 || (daysLeft <= 14 && !sch.is_locked)) {
        deadlines.push({
          id_modul: m.id_modul,
          nama_modul: m.nama_modul,
          nama_unit: m.units?.nama_unit ?? '-',
          nama_periode: sch.periodes?.nama_periode ?? '-',
          tenggat_unggah: sch.tenggat_unggah.toISOString(),
          days_left: daysLeft,
          is_overdue: isOverdue,
          is_locked: Boolean(sch.is_locked),
          done_count: done,
          total_count: total,
          pending_count: pending,
        });
      }
    }

    deadlines.sort(
      (a, b) =>
        new Date(a.tenggat_unggah).getTime() -
        new Date(b.tenggat_unggah).getTime(),
    );

    const upcomingDeadlineCount = deadlines.filter(
      (d) => d.pending_count > 0 && d.days_left <= 14,
    ).length;

    return {
      pending_review_count: pendingReviewCount,
      pending_deferred_count: pendingDeferredCount,
      pending_approval_count: pendingApprovalCount,
      pending_revision_count: pendingRevisionCount,
      unuploaded_count: unuploadedCount,
      upload_action_count: pendingRevisionCount + unuploadedCount,
      upcoming_deadline_count: upcomingDeadlineCount,
      upcoming_deadlines: deadlines.slice(0, 6),
    };
  }
}
