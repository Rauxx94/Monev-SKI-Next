import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Request,
  Res,
} from '@nestjs/common';
import type { Request as ExpressRequest, Response } from 'express';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { setAuditMeta } from '../common/utils/audit-meta.util';
import { EvidenceService } from '../evidence/evidence.service';
import { SubmitReviewsDto } from './dto/review.dto';
import { ReviewsService, type ReviewRequestUser } from './reviews.service';

interface AuthenticatedRequest extends ExpressRequest {
  user: ReviewRequestUser;
}

const MIME_BY_FORMAT: Record<string, string> = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
};

@Controller('reviews')
export class ReviewsController {
  constructor(
    private readonly reviewsService: ReviewsService,
    private readonly evidenceService: EvidenceService,
  ) {}

  @Get('queue')
  @RequirePermission('rev', 'can_view')
  getQueue(@Request() request: AuthenticatedRequest) {
    return this.reviewsService.getQueue(request.user);
  }

  @Post()
  @RequirePermission('rev', 'can_edit')
  async submitReviews(
    @Request() request: AuthenticatedRequest,
    @Body() dto: SubmitReviewsDto,
  ) {
    const result = await this.reviewsService.submitReviews(request.user, dto);
    setAuditMeta(
      request,
      'Evaluasi & Review Eviden',
      `${result.nama_modul} (${result.updated} berkas)`,
    );
    return result;
  }

  @Post('modules/:idModul/finalize')
  @RequirePermission('rev', 'can_approve')
  async finalizeModule(
    @Request() request: AuthenticatedRequest,
    @Param('idModul') idModul: string,
  ) {
    const result = await this.reviewsService.finalizeModule(idModul);
    setAuditMeta(request, 'Finalisasi Review Modul', result.nama_modul);
    return result;
  }

  @Get('evidence/:id/versions')
  @RequirePermission('rev', 'can_view')
  getEvidenceVersions(
    @Param('id') id: string,
    @Request() request: AuthenticatedRequest,
  ) {
    return this.evidenceService.getVersions(id, request.user);
  }

  @Get('evidence/:id/download')
  @RequirePermission('rev', 'can_view')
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
