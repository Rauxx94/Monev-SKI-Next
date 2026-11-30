import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { PermissionsGuard } from './common/guards/permissions.guard';
import { AuditLogInterceptor } from './common/interceptors/audit-log.interceptor';
import { UnitsModule } from './units/units.module';
import { PeriodsModule } from './periods/periods.module';
import { ModulesModule } from './modules/modules.module';
import { IndicatorsModule } from './indicators/indicators.module';
import { SchedulesModule } from './schedules/schedules.module';
import { EvidenceModule } from './evidence/evidence.module';
import { ReviewsModule } from './reviews/reviews.module';
import { ApprovalsModule } from './approvals/approvals.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { MonitoringModule } from './monitoring/monitoring.module';
import { RepositoryModule } from './repository/repository.module';
import { ReportsModule } from './reports/reports.module';
import { UsersModule } from './users/users.module';
import { PermissionsModule } from './permissions/permissions.module';
import { AuditModule } from './audit/audit.module';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    UnitsModule,
    PeriodsModule,
    ModulesModule,
    IndicatorsModule,
    SchedulesModule,
    EvidenceModule,
    ReviewsModule,
    ApprovalsModule,
    DashboardModule,
    MonitoringModule,
    RepositoryModule,
    ReportsModule,
    UsersModule,
    PermissionsModule,
    AuditModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_INTERCEPTOR, useClass: AuditLogInterceptor },
  ],
})
export class AppModule {}