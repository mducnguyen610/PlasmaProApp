import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Roles } from '../auth/guard.js';
import { AuthService } from '../auth/service.js';
import type { User } from '../auth/user.js';
import { AddDemographic, ArchivePatient, CreatePatient, UpdatePatient } from './dto.js';
import { PatientsService } from './service.js';

@ApiTags('Hồ sơ bệnh nhân')
@ApiBearerAuth()
@Controller('patients')
export class PatientsController {
  constructor(private readonly patients: PatientsService, private readonly auth: AuthService) {}

  @Get()
  list(@CurrentUser() user: User) {
    return this.patients.list(user);
  }

  @Roles('doctor') @Get('mine')
  @ApiQuery({ name: 'view', required: false, enum: ['summary'] })
  mine(@CurrentUser() user: User, @Query('view') view?: string) {
    return this.patients.mine(user, view === 'summary');
  }

  @Roles('doctor') @Get(':id/record')
  record(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.patients.record(user, id);
  }

  /** Hồ sơ của chính bệnh nhân đang đăng nhập. */
  @Roles('patient') @Get('me')
  own(@CurrentUser() user: User) {
    return this.patients.own(user);
  }

  @Roles('doctor') @Post()
  create(@CurrentUser() user: User, @Body() body: CreatePatient) {
    return this.patients.create(user, body);
  }

  @Roles('doctor') @Patch(':id')
  update(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: UpdatePatient) {
    return this.patients.update(user, id, body);
  }

  @Roles('doctor') @Post(':id/demographics')
  addDemographic(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: AddDemographic) {
    return this.patients.addDemographic(user, id, body);
  }

  @Roles('doctor') @Post(':id/archive') @HttpCode(200)
  archive(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: ArchivePatient) {
    return this.patients.setArchived(user, id, true, body);
  }

  @Roles('doctor') @Post(':id/restore') @HttpCode(200)
  restore(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: ArchivePatient) {
    return this.patients.setArchived(user, id, false, body);
  }

  @Roles('doctor', 'patient') @Get(':id')
  get(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.patients.get(user, id);
  }

  @Roles('doctor') @Post(':id/activation')
  async activation(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    await this.patients.assertOwner(user, id);
    return this.auth.issueActivation(user, id);
  }
}
