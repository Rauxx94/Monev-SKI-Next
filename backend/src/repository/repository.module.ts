import { Module } from '@nestjs/common';
import { EvidenceModule } from '../evidence/evidence.module';
import { RepositoryController } from './repository.controller';

@Module({
  imports: [EvidenceModule],
  controllers: [RepositoryController],
})
export class RepositoryModule {}
