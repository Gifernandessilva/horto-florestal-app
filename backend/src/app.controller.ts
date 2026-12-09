import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { AppService } from './app.service';

@Controller('api')
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getStatus() {
    return this.appService.getStatus();
  }

  @Get('monitor')
  getMonitor() {
    return this.appService.getSystemMonitor();
  }

  @Get('members')
  getMembers() {
    return this.appService.getMembers();
  }

  @Post('members')
  createMember(
    @Body()
    body: {
      name: string;
      phone: string;
      pin?: string;
      role?: string;
      monthlyGoal?: number;
      yearlyGoal?: number;
      serviceGroup?: string;
      canUseTimer?: boolean;
      canViewAllHours?: boolean;
      canAssignParts?: boolean;
    },
  ) {
    return this.appService.createMember(body);
  }

  @Patch('members/:id')
  updateMember(
    @Param('id') id: string,
    @Body()
    body: {
      actorId?: string;
      name?: string;
      phone?: string;
      role?: string;
      monthlyGoal?: number;
      yearlyGoal?: number;
      serviceGroup?: string;
      canUseTimer?: boolean;
      canViewAllHours?: boolean;
      canAssignParts?: boolean;
    },
  ) {
    return this.appService.updateMember(id, body);
  }

  @Patch('members/:id/elder')
  updateMemberElder(
    @Param('id') id: string,
    @Body() body: { elderId?: string | null },
  ) {
    return this.appService.updateMemberElder(id, body.elderId ?? null);
  }

  @Post('members/:id/permissions')
  updateMemberPermissions(
    @Param('id') id: string,
    @Body()
    body: {
      actorId: string;
      canUseTimer?: boolean;
      canViewAllHours?: boolean;
      canAssignParts?: boolean;
    },
  ) {
    return this.appService.updateMemberPermissions(id, body);
  }

  @Delete('members/:id')
  deleteMember(
    @Param('id') id: string,
    @Query('actorId') actorId?: string,
    @Query('pin') pin?: string,
  ) {
    return this.appService.deleteMember(id, actorId, pin);
  }

  @Post('timelogs/sync')
  syncTimeLogs(
    @Body()
    body: {
      memberId: string;
      logs: Array<{
        id: string;
        date: string;
        durationSec: number;
        revisitas?: number;
        estudos?: number;
      }>;
    },
  ) {
    return this.appService.syncTimeLogs(body);
  }

  @Delete('timelogs/:id')
  deleteTimeLog(@Param('id') id: string) {
    return this.appService.deleteTimeLog(id);
  }

  @Post('reports/submit')
  submitReport(
    @Body()
    body: {
      memberId: string;
      monthYear: string;
      totalHours: number;
      revisitas: number;
      estudos: number;
      observacoes?: string;
      elderId?: string;
    },
  ) {
    return this.appService.submitReport(body);
  }

  @Post('reports/run-cron-test')
  runCronTest() {
    return this.appService.runMonthlyAutoSendTest();
  }

  @Get('assignments')
  getAssignments() {
    return this.appService.getAssignments();
  }

  @Post('assignments')
  createAssignment(
    @Body()
    body: {
      cargo: string;
      theme?: string;
      data: string;
      local: string;
      memberId: string;
      actorId?: string;
    },
  ) {
    return this.appService.createAssignment(body);
  }

  @Post('assignments/:id/confirm')
  confirmAssignment(@Param('id') id: string) {
    return this.appService.confirmAssignment(id);
  }

  @Delete('assignments/:id')
  deleteAssignment(@Param('id') id: string) {
    return this.appService.deleteAssignment(id);
  }

  @Get('midweek-meetings')
  getMidweekMeetings() {
    return this.appService.getMidweekMeetings();
  }

  @Post('midweek-meetings')
  createMidweekMeeting(
    @Body()
    body: {
      weekLabel: string;
      chairman: string;
      openingPrayer: string;
      closingPrayer: string;
      parts?: unknown[];
      actorId?: string;
    },
  ) {
    return this.appService.createMidweekMeeting(body);
  }

  @Put('midweek-meetings/:id')
  updateMidweekMeeting(
    @Param('id') id: string,
    @Body()
    body: {
      weekLabel: string;
      chairman: string;
      openingPrayer: string;
      closingPrayer: string;
      parts?: unknown[];
      actorId?: string;
    },
  ) {
    return this.appService.updateMidweekMeeting(id, body);
  }

  @Delete('midweek-meetings/:id')
  deleteMidweekMeeting(@Param('id') id: string) {
    return this.appService.deleteMidweekMeeting(id);
  }

  @Get('cleaning-schedules')
  getCleaningSchedules() {
    return this.appService.getCleaningSchedules();
  }

  @Post('cleaning-schedules')
  createCleaningSchedule(
    @Body()
    body: {
      weekLabel: string;
      groupName: string;
      notes?: string | null;
      actorId?: string;
    },
  ) {
    return this.appService.createCleaningSchedule(body);
  }

  @Delete('cleaning-schedules/:id')
  deleteCleaningSchedule(@Param('id') id: string) {
    return this.appService.deleteCleaningSchedule(id);
  }

  @Get('field-notes')
  getFieldNotes(@Query('memberId') memberId?: string) {
    return this.appService.getFieldNotes(memberId);
  }

  @Post('field-notes')
  createFieldNote(
    @Body()
    body: {
      memberId: string;
      type: string;
      personName: string;
      place: string;
      topicDiscussed?: string;
      stoppedAt?: string;
    },
  ) {
    return this.appService.createFieldNote(body);
  }

  @Put('field-notes/:id')
  updateFieldNote(
    @Param('id') id: string,
    @Body()
    body: {
      type?: string;
      personName?: string;
      place?: string;
      topicDiscussed?: string;
      stoppedAt?: string;
    },
  ) {
    return this.appService.updateFieldNote(id, body);
  }

  @Delete('field-notes/:id')
  deleteFieldNote(@Param('id') id: string) {
    return this.appService.deleteFieldNote(id);
  }
}