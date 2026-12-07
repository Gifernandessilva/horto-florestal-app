/* cspell:disable */
import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { AppService } from './app.service';

@Controller('api')
export class AppController {
  constructor(private readonly appService: AppService) {}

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
      congregationId?: string;
      assignedElderId?: string;
    },
  ) {
    return this.appService.createMember(body);
  }

  @Patch('members/:id/elder')
  setAssignedElder(
    @Param('id') id: string,
    @Body() body: { elderId: string | null },
  ) {
    return this.appService.setAssignedElder(id, body.elderId);
  }

  @Post('members/:id/permissions')
  updateMemberPermissions(
    @Param('id') id: string,
    @Body()
    body: {
      actorId?: string;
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

  @Get('field-notes')
  getFieldNotes(@Query('memberId') memberId?: string) {
    return this.appService.getFieldNotes(memberId);
  }

  @Post('field-notes')
  createFieldNote(
    @Body()
    body: {
      memberId: string;
      type: 'revisita' | 'estudante';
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
      type?: 'revisita' | 'estudante';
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

  @Post('timelogs/sync')
  syncTimeLogs(
    @Body()
    body: {
      memberId: string;
      logs: Array<{
        id?: string;
        date: string;
        durationSec: number;
        revisitas?: number;
        estudos?: number;
      }>;
    },
  ) {
    return this.appService.syncTimeLogs(body.memberId, body.logs);
  }

  @Delete('timelogs/:id')
  deleteTimeLog(@Param('id') id: string) {
    return this.appService.deleteTimeLog(id);
  }

  @Post('reports/submit')
  submitMonthlyReport(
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
    return this.appService.submitMonthlyReport(body);
  }

  @Post('reports/run-cron-test')
  runCronTest() {
    return this.appService.dispatchMonthlyReportsOnFirstDay();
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
      parts: unknown[];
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
      parts: unknown[];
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
    },
  ) {
    return this.appService.createCleaningSchedule(body);
  }

  @Delete('cleaning-schedules/:id')
  deleteCleaningSchedule(@Param('id') id: string) {
    return this.appService.deleteCleaningSchedule(id);
  }
}