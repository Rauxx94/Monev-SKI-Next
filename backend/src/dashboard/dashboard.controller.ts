import { Controller, Get, Request } from '@nestjs/common';
import type { Request as ExpressRequest } from 'express';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import {
  DashboardService,
  type DashboardRequestUser,
} from './dashboard.service';

interface AuthenticatedRequest extends ExpressRequest {
  user: DashboardRequestUser;
}

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get()
  @RequirePermission('dash', 'can_view')
  getDashboard(@Request() request: AuthenticatedRequest) {
    return this.dashboardService.getDashboard(request.user);
  }

  @Get('notifications')
  @RequirePermission('dash', 'can_view')
  getNotifications(@Request() request: AuthenticatedRequest) {
    return this.dashboardService.getNotifications(request.user);
  }
}
