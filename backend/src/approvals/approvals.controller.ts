import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Request,
  Res,
} from '@nestjs/common';
import type { Request as ExpressRequest, Response } from 'express';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { setAuditMeta } from '../common/utils/audit-meta.util';
import { EvidenceService } from '../evidence/evidence.service';
import {
  CreateRecommendationDto,
  LeaderBulkApproveDto,
  LeaderDecisionDto,
} from './dto/approval.dto';
import { ApprovalsService, type ApprovalRequestUser } from './approvals.service';

interface AuthenticatedRequest extends ExpressRequest {
  user: ApprovalRequestUser;
}

const MIME_BY_FORMAT: Record<string, string> = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
};

@Controller('approvals')
export class ApprovalsController {
  constructor(
    private readonly approvalsService: ApprovalsService,
    private readonly evidenceService: EvidenceService,
  ) { }

  @Get('leader/queue')
  @RequirePermission('apm', 'can_view')
  getLeaderQueue() {
    return this.approvalsService.getLeaderQueue();
  }

  @Patch('recommendations/:id/seen')
  @RequirePermission('apm', 'can_view')
  async markRecommendationSeen(
    @Request() request: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    const result = await this.approvalsService.markRecommendationSeen(id);
    setAuditMeta(
      request,
      'Membaca Rekomendasi Pimpinan',
      result.moduls.nama_modul,
    );
    return result;
  }

  @Post('leader/bulk')
  @RequirePermission('apm', 'can_approve')
  async leaderBulkApprove(
    @Request() request: AuthenticatedRequest,
    @Body() dto: LeaderBulkApproveDto,
  ) {
    const result = await this.approvalsService.leaderBulkApprove(request.user, dto);
    setAuditMeta(
      request,
      'Bulk Approval Pimpinan',
      `${result.nama_modul} (${result.updated} berkas)`,
    );
    return result;
  }

  @Post('leader/decision')
  @RequirePermission('apm', 'can_approve')
  async leaderDecision(
    @Request() request: AuthenticatedRequest,
    @Body() dto: LeaderDecisionDto,
  ) {
    const result = await this.approvalsService.leaderDecision(request.user, dto);
    setAuditMeta(
      request,
      `Keputusan Pimpinan (${dto.keputusan})`,
      result.nama_modul,
    );
    return result;
  }

  @Post('recommendations')
  @RequirePermission('rev', 'can_approve')
  async upsertRecommendation(
    @Request() request: AuthenticatedRequest,
    @Body() dto: CreateRecommendationDto,
  ) {
    const result = await this.approvalsService.upsertRecommendation(request.user, dto);
    setAuditMeta(
      request,
      'Simpan Rekomendasi Ketua SKI',
      result.nama_modul,
    );
    return result;
  }

  @Get('evidence/:id/versions')
  @RequirePermission('apm', 'can_view')
  getEvidenceVersions(
    @Param('id') id: string,
    @Request() request: AuthenticatedRequest,
  ) {
    return this.evidenceService.getVersions(id, request.user);
  }

  @Get('evidence/:id/download')
  @RequirePermission('apm', 'can_view')
  async downloadEvidence(
    @Param('id') id: string,
    @Query('inline') inline: string | undefined,
    @Request() request: AuthenticatedRequest,
    @Res() response: Response,
  ) {
    const info = await this.evidenceService.getDownloadInfo(id, request.user);
    if (info.type === 'external') {
      response.json({ type: 'external', url: info.url, nama_file: info.nama_file });
      return;
    }

    const mime =
      MIME_BY_FORMAT[info.format_file.toLowerCase()] ?? 'application/octet-stream';
    const dispositionType = inline === '1' ? 'inline' : 'attachment';
    const safeName = info.nama_file.replace(/["\r\n]/g, '_');
    const finalName = safeName.toLowerCase().endsWith(`.${info.format_file.toLowerCase()}`)
      ? safeName
      : `${safeName}.${info.format_file}`;

    response.setHeader('Content-Type', mime);
    response.setHeader(
      'Content-Disposition',
      `${dispositionType}; filename="${encodeURIComponent(finalName)}"`,
    );
    response.sendFile(info.filePath);
  }
}
