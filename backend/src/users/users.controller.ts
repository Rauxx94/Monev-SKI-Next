import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import {
  CreateUserDto,
  ToggleUserStatusDto,
  UpdateUserDto,
} from './dto/user.dto';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @RequirePermission('usr', 'can_view')
  listUsers() {
    return this.usersService.listUsers();
  }

  @Post()
  @RequirePermission('usr', 'can_create')
  create(@Body() dto: CreateUserDto) {
    return this.usersService.create(dto);
  }

  @Patch(':id')
  @RequirePermission('usr', 'can_edit')
  update(@Param('id') id: string, @Body() dto: UpdateUserDto) {
    return this.usersService.update(id, dto);
  }

  @Patch(':id/status')
  @RequirePermission('usr', 'can_edit')
  toggleStatus(@Param('id') id: string, @Body() dto: ToggleUserStatusDto) {
    return this.usersService.toggleStatus(id, dto);
  }

  @Delete(':id')
  @RequirePermission('usr', 'can_delete')
  remove(@Param('id') id: string) {
    return this.usersService.remove(id);
  }
}
