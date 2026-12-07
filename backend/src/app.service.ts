/* cspell:disable */
import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from './prisma.service';

@Injectable()
export class AppService {
  private readonly logger = new Logger(AppService.name);

  constructor(private prisma: PrismaService) {}

  getMembers() {
    return this.prisma.member.findMany({
      include: {
        timeLogs: true,
        monthlyReports: true,
      } as any,
      orderBy: { name: 'asc' },
    } as any);
  }

  createMember(data: {
    name: string;
    phone: string;
    pin?: string;
    role?: string;
    monthlyGoal?: number;
    yearlyGoal?: number;
    serviceGroup?: string;
    congregationId?: string;
    assignedElderId?: string;
  }) {
    const monthlyGoal = data.monthlyGoal ?? 0;
    return this.prisma.member.create({
      data: {
        name: data.name.trim(),
        phone: data.phone.trim(),
        pin: data.pin || '1234',
        role: data.role || 'PUBLICADOR',
        monthlyGoal,
        yearlyGoal: data.yearlyGoal ?? monthlyGoal * 12,
        serviceGroup: data.serviceGroup || 'Grupo 1 - Horto',
        ...(data.congregationId ? { congregationId: data.congregationId } : {}),
        ...(data.assignedElderId ? { assignedElderId: data.assignedElderId } : {}),
      } as any,
    });
  }

  async setAssignedElder(memberId: string, elderId: string | null) {
    return this.prisma.member.update({
      where: { id: memberId },
      data: { assignedElderId: elderId } as any,
    });
  }

  @Cron('0 8 1 * *', {
    timeZone: 'America/Rio_Branco',
  })
  async dispatchMonthlyReportsOnFirstDay() {
    const now = new Date();
    const ano = now.getFullYear();
    const mes = String(now.getMonth() + 1).padStart(2, '0');
    const monthYear = `${ano}-${mes}`;

    const allMembers = (await this.prisma.member.findMany({
      include: { timeLogs: true, monthlyReports: true } as any,
    } as any)) as Array<any>;

    const elders = allMembers.filter((m) =>
      ['ANCIAO', 'DESENVOLVEDOR', 'ADMIN'].includes(String(m.role || '').toUpperCase())
    );
    const defaultElder = elders[0] || null;

    let enviados = 0;

    for (const member of allMembers) {
      const targetElder =
        allMembers.find((m) => m.id === member.assignedElderId) || defaultElder;

      if (!targetElder) continue;

      const totalSec = (member.timeLogs || []).reduce(
        (acc: number, l: { durationSec?: number }) => acc + (l.durationSec || 0),
        0
      );
      const totalHours = +(totalSec / 3600).toFixed(2);
      const revisitas = (member.timeLogs || []).reduce(
        (acc: number, l: { revisitas?: number }) => acc + (l.revisitas || 0),
        0
      );
      const estudos = (member.timeLogs || []).reduce(
        (acc: number, l: { estudos?: number }) => acc + (l.estudos || 0),
        0
      );

      const obsTexto = `Enviado automaticamente no dia 1 para o ancião ${targetElder.name}`;

      const existing = await this.prisma.monthlyReport.findFirst({
        where: { memberId: member.id, monthYear } as any,
      });

      if (existing) {
        await this.prisma.monthlyReport.update({
          where: { id: existing.id },
          data: {
            totalHours,
            revisitas,
            estudos,
            observacoes: obsTexto,
            status: 'entregue',
          } as any,
        });
      } else {
        await this.prisma.monthlyReport.create({
          data: {
            memberId: member.id,
            monthYear,
            totalHours,
            revisitas,
            estudos,
            observacoes: obsTexto,
            status: 'entregue',
          } as any,
        });
      }

      enviados += 1;
    }

    this.logger.log(
      `Envio automático (${monthYear}) concluído para ${enviados} membro(s).`
    );
    return { ok: true, monthYear, enviados };
  }

  async updateMemberPermissions(
    id: string,
    body: {
      actorId?: string;
      canUseTimer?: boolean;
      canViewAllHours?: boolean;
      canAssignParts?: boolean;
    },
  ) {
    return this.prisma.member.update({
      where: { id },
      data: {
        ...(body.canUseTimer !== undefined ? { canUseTimer: body.canUseTimer } : {}),
        ...(body.canViewAllHours !== undefined ? { canViewAllHours: body.canViewAllHours } : {}),
        ...(body.canAssignParts !== undefined ? { canAssignParts: body.canAssignParts } : {}),
      } as any,
    });
  }

  async deleteMember(id: string, actorId?: string, pin?: string) {
    if (actorId && pin) {
      const actor = await this.prisma.member.findUnique({ where: { id: actorId } });
      if (!actor || (actor as any).pin !== pin) {
        return { deleted: false, error: 'Senha inválida para confirmar a remoção.' };
      }
    }
    const target = await this.prisma.member.findUnique({ where: { id } });
    if (!target) {
      return { deleted: false, error: 'Membro não encontrado.' };
    }
    await this.prisma.member.delete({ where: { id } });
    return { deleted: true, removedName: target.name };
  }

  async getFieldNotes(memberId?: string) {
    const prismaAny = this.prisma as any;
    if (!prismaAny.fieldNote) return [];
    return prismaAny.fieldNote.findMany({
      where: memberId ? { memberId } : undefined,
      orderBy: { updatedAt: 'desc' },
    });
  }

  async createFieldNote(data: {
    memberId: string;
    type: 'revisita' | 'estudante';
    personName: string;
    place: string;
    topicDiscussed?: string;
    stoppedAt?: string;
  }) {
    const prismaAny = this.prisma as any;
    return prismaAny.fieldNote.create({
      data: {
        memberId: data.memberId,
        type: data.type,
        personName: data.personName.trim(),
        place: data.place.trim(),
        topicDiscussed: (data.topicDiscussed || '').trim(),
        stoppedAt: (data.stoppedAt || '').trim(),
      },
    });
  }

  async updateFieldNote(
    id: string,
    data: {
      type?: 'revisita' | 'estudante';
      personName?: string;
      place?: string;
      topicDiscussed?: string;
      stoppedAt?: string;
    },
  ) {
    const prismaAny = this.prisma as any;
    return prismaAny.fieldNote.update({
      where: { id },
      data: {
        ...(data.type !== undefined ? { type: data.type } : {}),
        ...(data.personName !== undefined ? { personName: data.personName.trim() } : {}),
        ...(data.place !== undefined ? { place: data.place.trim() } : {}),
        ...(data.topicDiscussed !== undefined ? { topicDiscussed: data.topicDiscussed.trim() } : {}),
        ...(data.stoppedAt !== undefined ? { stoppedAt: data.stoppedAt.trim() } : {}),
      },
    });
  }

  async deleteFieldNote(id: string) {
    const prismaAny = this.prisma as any;
    return prismaAny.fieldNote.delete({
      where: { id },
    });
  }

  async syncTimeLogs(
    memberId: string,
    logs: Array<{
      id?: string;
      date: string;
      durationSec: number;
      revisitas?: number;
      estudos?: number;
    }>,
  ) {
    for (const log of logs) {
      await this.prisma.timeLog.create({
        data: {
          ...(log.id ? { id: log.id } : {}),
          memberId,
          date: log.date,
          durationSec: log.durationSec,
          revisitas: log.revisitas ?? 0,
          estudos: log.estudos ?? 0,
        } as any,
      });
    }
    return { ok: true };
  }

  async deleteTimeLog(id: string) {
    await this.prisma.timeLog.delete({ where: { id } });
    return { deleted: true };
  }

  async submitMonthlyReport(data: {
    memberId: string;
    monthYear: string;
    totalHours: number;
    revisitas: number;
    estudos: number;
    observacoes?: string;
    elderId?: string;
  }) {
    if (data.elderId) {
      await this.setAssignedElder(data.memberId, data.elderId);
    }

    const existing = await this.prisma.monthlyReport.findFirst({
      where: { memberId: data.memberId, monthYear: data.monthYear } as any,
    });

    const obsAtual = existing ? ((existing as Record<string, unknown>).observacoes as string | undefined) : undefined;

    if (existing) {
      return this.prisma.monthlyReport.update({
        where: { id: existing.id },
        data: {
          totalHours: data.totalHours,
          revisitas: data.revisitas,
          estudos: data.estudos,
          observacoes: data.observacoes ?? obsAtual ?? '',
          status: 'entregue',
        } as any,
      });
    }

    return this.prisma.monthlyReport.create({
      data: {
        memberId: data.memberId,
        monthYear: data.monthYear,
        totalHours: data.totalHours,
        revisitas: data.revisitas,
        estudos: data.estudos,
        observacoes: data.observacoes || '',
        status: 'entregue',
      } as any,
    });
  }

  getAssignments() {
    return this.prisma.assignment.findMany({
      include: { member: { select: { id: true, name: true } } },
    } as any);
  }

  createAssignment(data: {
    cargo: string;
    theme?: string;
    data: string;
    local: string;
    memberId: string;
  }) {
    return this.prisma.assignment.create({
      data: {
        cargo: data.cargo,
        theme: data.theme || null,
        data: data.data,
        local: data.local,
        memberId: data.memberId,
      } as any,
    });
  }

  confirmAssignment(id: string) {
    return this.prisma.assignment.update({
      where: { id },
      data: { status: 'confirmado' } as any,
    });
  }

  async deleteAssignment(id: string) {
    await this.prisma.assignment.delete({ where: { id } });
    return { deleted: true };
  }

  getMidweekMeetings() {
    return (this.prisma as any).midweekMeeting.findMany();
  }

  createMidweekMeeting(data: {
    weekLabel: string;
    chairman: string;
    openingPrayer: string;
    closingPrayer: string;
    parts: unknown[];
  }) {
    return (this.prisma as any).midweekMeeting.create({
      data: {
        weekLabel: data.weekLabel,
        chairman: data.chairman,
        openingPrayer: data.openingPrayer,
        closingPrayer: data.closingPrayer,
        partsJson: JSON.stringify(data.parts),
      },
    });
  }

  updateMidweekMeeting(
    id: string,
    data: {
      weekLabel: string;
      chairman: string;
      openingPrayer: string;
      closingPrayer: string;
      parts: unknown[];
    },
  ) {
    return (this.prisma as any).midweekMeeting.update({
      where: { id },
      data: {
        weekLabel: data.weekLabel,
        chairman: data.chairman,
        openingPrayer: data.openingPrayer,
        closingPrayer: data.closingPrayer,
        partsJson: JSON.stringify(data.parts),
      },
    });
  }

  async deleteMidweekMeeting(id: string) {
    await (this.prisma as any).midweekMeeting.delete({ where: { id } });
    return { deleted: true };
  }

  getCleaningSchedules() {
    return (this.prisma as any).cleaningSchedule.findMany();
  }

  createCleaningSchedule(data: {
    weekLabel: string;
    groupName: string;
    notes?: string | null;
  }) {
    return (this.prisma as any).cleaningSchedule.create({
      data: {
        weekLabel: data.weekLabel,
        groupName: data.groupName,
        notes: data.notes || null,
      },
    });
  }

  async deleteCleaningSchedule(id: string) {
    await (this.prisma as any).cleaningSchedule.delete({ where: { id } });
    return { deleted: true };
  }
}