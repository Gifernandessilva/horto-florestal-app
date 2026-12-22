import { Body, Controller, Delete, Get, Param, Patch, Post, Put } from '@nestjs/common';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get('midweek-meetings')
  async getMidweekMeetings() {
    return this.appService.getMidweekMeetings();
  }

  @Post('midweek-meetings')
  async createMidweekMeeting(
    @Body()
    body: {
      weekLabel: string;
      chairman: string;
      openingPrayer: string;
      closingPrayer: string;
      parts?: Array<{
        section: string;
        title: string;
        description?: string;
        assignee: string;
        assistant?: string;
      }>;
    },
  ) {
    return this.appService.createMidweekMeeting(body);
  }

  @Post('midweek-meetings/import-jw')
  async importMidweekFromJw(@Body() body: { url?: string }) {
    return this.appService.importMidweekFromJw(body?.url);
  }

  @Post('midweek-meetings/reset-clean')
  async resetAndSeedWeeks() {
    return this.appService.resetAndSeedWeeks();
  }

  @Put('midweek-meetings/:id')
  async updateMidweekMeeting(
    @Param('id') id: string,
    @Body()
    body: {
      weekLabel: string;
      chairman: string;
      openingPrayer: string;
      closingPrayer: string;
      parts?: Array<{
        section: string;
        title: string;
        description?: string;
        assignee: string;
        assistant?: string;
      }>;
    },
  ) {
    return this.appService.updateMidweekMeeting(id, body);
  }

  @Delete('midweek-meetings/:id')
  async deleteMidweekMeeting(@Param('id') id: string) {
    return this.appService.deleteMidweekMeeting(id);
  }

  @Get('parts-history')
  async getPartsHistory() {
    return this.appService.getPartsHistory();
  }

  @Post('parts-history')
  async createPartHistory(
    @Body()
    body: {
      personName: string;
      dateStr: string;
      partTitle: string;
      roleType?: string;
      partner?: string;
    },
  ) {
    return this.appService.createPartHistory(body);
  }

  @Delete('parts-history/:id')
  async deletePartHistory(@Param('id') id: string) {
    return this.appService.deletePartHistory(id);
  }

  @Get('members')
  async getMembers() {
    return this.appService.getMembers();
  }

  @Post('members')
  async createMember(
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
  async updateMember(
    @Param('id') id: string,
    @Body()
    body: {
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

  @Delete('members/:id')
  async deleteMember(@Param('id') id: string) {
    return this.appService.deleteMember(id);
  }
}