import type { Request } from 'express';

export interface AuditMeta {
  jenisAksi: string;
  objekTarget: string;
}

export interface AuditAwareRequest extends Request {
  auditMeta?: AuditMeta;
  skipAudit?: boolean;
}

export function setAuditMeta(
  request: Request,
  jenisAksi: string,
  objekTarget: string,
): void {
  const req = request as AuditAwareRequest;
  req.auditMeta = {
    jenisAksi: jenisAksi.slice(0, 100),
    objekTarget: objekTarget.slice(0, 200),
  };
}

export function markSkipAudit(request: Request): void {
  (request as AuditAwareRequest).skipAudit = true;
}
