import { Module } from '@nestjs/common';
import { EvidenceModule } from '../evidence/evidence.module';
import { MonitoringController } from './monitoring.controller';

@Module({
  imports: [EvidenceModule],
  controllers: [MonitoringController],
})
export class MonitoringModule {}
