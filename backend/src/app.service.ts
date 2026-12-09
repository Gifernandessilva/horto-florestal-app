import { Injectable } from '@nestjs/common';
import { PrismaService } from './prisma.service';

@Injectable()
export class AppService {
  constructor(private readonly prisma: PrismaService) {}

  private hasTag(role: string | null | undefined, tag: string): boolean {
    const tokens = (role || '')
      .toUpperCase()
      .split('+')
      .map((t) => t.trim());
    return tokens.includes(tag.toUpperCase());
  }

  private isElderOrDevRole(role?: string | null): boolean {
    return (
      this.hasTag(role, 'ANCIAO') ||
      this.hasTag(role, 'DESENVOLVEDOR') ||
      this.hasTag(role, 'ADMIN')
    );
  }

  getStatus() {
    return { ok: true, service: 'horto-florestal-backend' };
  }

  async getMembers() {
    return this.prisma.member.findMany({
      orderBy: { name: 'asc' },
      include: {
        timeLogs: true,
        monthlyReports: { orderBy: { monthYear: 'desc' } },
      },
    });
  }

  async createMember(body: {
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
  }) {
    const cargo = (body.role || 'PUBLICADOR').toUpperCase();
    const fullAccess = this.isElderOrDevRole(cargo);
    const metaMensal =
      body.monthlyGoal !== undefined
        ? Number(body.monthlyGoal)
        : this.hasTag(cargo, 'PIONEIRO_ESPECIAL')
        ? 100
        : this.hasTag(cargo, 'PIONEIRO_REGULAR')
        ? 50
        : this.hasTag(cargo, 'PIONEIRO_AUXILIAR')
        ? 30
        : 0;

    return this.prisma.member.create({
      data: {
        name: body.name.trim(),
        phone: body.phone.trim(),
        pin: (body.pin || '1234').trim(),
        role: cargo,
        monthlyGoal: metaMensal,
        yearlyGoal:
          body.yearlyGoal !== undefined ? Number(body.yearlyGoal) : metaMensal * 12,
        serviceGroup: (body.serviceGroup || 'Grupo 1 - Horto').trim(),
        canUseTimer: fullAccess ? true : Boolean(body.canUseTimer),
        canViewAllHours: fullAccess ? true : Boolean(body.canViewAllHours),
        canAssignParts: fullAccess ? true : Boolean(body.canAssignParts),
      },
      include: {
        timeLogs: true,
        monthlyReports: true,
      },
    });
  }

  async updateMember(
    id: string,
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
    if (body.actorId) {
      const actor = await this.prisma.member.findUnique({ where: { id: body.actorId } });
      if (!this.isElderOrDevRole(actor?.role)) {
        return { error: 'Apenas Anciãos ou Desenvolvedores podem editar membros.' };
      }
    }

    const cargo = body.role ? body.role.toUpperCase() : undefined;
    const fullAccess = cargo !== undefined ? this.isElderOrDevRole(cargo) : undefined;

    return this.prisma.member.update({
      where: { id },
      data: {
        ...(body.name !== undefined ? { name: body.name.trim() } : {}),
        ...(body.phone !== undefined ? { phone: body.phone.trim() } : {}),
        ...(cargo !== undefined ? { role: cargo } : {}),
        ...(body.monthlyGoal !== undefined ? { monthlyGoal: Number(body.monthlyGoal) } : {}),
        ...(body.yearlyGoal !== undefined ? { yearlyGoal: Number(body.yearlyGoal) } : {}),
        ...(body.serviceGroup !== undefined
          ? { serviceGroup: body.serviceGroup.trim() }
          : {}),
        ...(fullAccess
          ? {
              canUseTimer: true,
              canViewAllHours: true,
              canAssignParts: true,
            }
          : {
              ...(body.canUseTimer !== undefined
                ? { canUseTimer: body.canUseTimer }
                : {}),
              ...(body.canViewAllHours !== undefined
                ? { canViewAllHours: body.canViewAllHours }
                : {}),
              ...(body.canAssignParts !== undefined
                ? { canAssignParts: body.canAssignParts }
                : {}),
            }),
      },
      include: {
        timeLogs: true,
        monthlyReports: true,
      },
    });
  }

  async updateMemberElder(id: string, elderId: string | null) {
    return this.prisma.member.update({
      where: { id },
      data: { assignedElderId: elderId },
    });
  }

  async updateMemberPermissions(
    id: string,
    body: {
      actorId: string;
      canUseTimer?: boolean;
      canViewAllHours?: boolean;
      canAssignParts?: boolean;
    },
  ) {
    const actor = await this.prisma.member.findUnique({ where: { id: body.actorId } });
    if (!this.isElderOrDevRole(actor?.role)) {
      return { error: 'Sem permissão para alterar permissões de membros.' };
    }

    const target = await this.prisma.member.findUnique({ where: { id } });
    if (!target) {
      return { error: 'Membro não encontrado.' };
    }

    if (this.isElderOrDevRole(target.role)) {
      return this.prisma.member.update({
        where: { id },
        data: {
          canUseTimer: true,
          canViewAllHours: true,
          canAssignParts: true,
        },
      });
    }

    return this.prisma.member.update({
      where: { id },
      data: {
        ...(body.canUseTimer !== undefined ? { canUseTimer: body.canUseTimer } : {}),
        ...(body.canViewAllHours !== undefined
          ? { canViewAllHours: body.canViewAllHours }
          : {}),
        ...(body.canAssignParts !== undefined
          ? { canAssignParts: body.canAssignParts }
          : {}),
      },
    });
  }

  async deleteMember(id: string, actorId?: string, pin?: string) {
    if (!actorId) {
      return { deleted: false, error: 'Identificação do responsável ausente.' };
    }

    const actor = await this.prisma.member.findUnique({ where: { id: actorId } });
    if (!this.isElderOrDevRole(actor?.role)) {
      return {
        deleted: false,
        error: 'Apenas Anciãos ou Desenvolvedores podem remover membros.',
      };
    }

    if (!pin || actor?.pin !== pin.trim()) {
      return { deleted: false, error: 'Senha (PIN) incorreta.' };
    }

    const target = await this.prisma.member.findUnique({ where: { id } });
    if (!target) {
      return { deleted: false, error: 'Membro não encontrado.' };
    }

    await this.prisma.timeLog.deleteMany({ where: { memberId: id } });
    await this.prisma.monthlyReport.deleteMany({ where: { memberId: id } });
    await this.prisma.assignment.deleteMany({ where: { memberId: id } });
    await this.prisma.member.delete({ where: { id } });

    return { deleted: true, removedName: target.name };
  }

  async syncTimeLogs(body: {
    memberId: string;
    logs: Array<{
      id: string;
      date: string;
      durationSec: number;
      revisitas?: number;
      estudos?: number;
    }>;
  }) {
    const member = await this.prisma.member.findUnique({ where: { id: body.memberId } });
    if (!member) {
      return { error: 'Membro não encontrado.' };
    }

    const created: unknown[] = [];
    for (const log of body.logs || []) {
      const saved = await this.prisma.timeLog.upsert({
        where: { id: log.id },
        update: {
          date: log.date,
          durationSec: Number(log.durationSec) || 0,
          revisitas: Number(log.revisitas) || 0,
          estudos: Number(log.estudos) || 0,
          synced: true,
        },
        create: {
          id: log.id,
          memberId: body.memberId,
          date: log.date,
          durationSec: Number(log.durationSec) || 0,
          revisitas: Number(log.revisitas) || 0,
          estudos: Number(log.estudos) || 0,
          synced: true,
        },
      });
      created.push(saved);
    }

    return { ok: true, count: created.length, logs: created };
  }

  async deleteTimeLog(id: string) {
    try {
      await this.prisma.timeLog.delete({ where: { id } });
      return { ok: true };
    } catch {
      return { error: 'Sessão não encontrada para remoção.' };
    }
  }

  async submitReport(body: {
    memberId: string;
    monthYear: string;
    totalHours: number;
    revisitas: number;
    estudos: number;
    observacoes?: string;
    elderId?: string;
  }) {
    if (body.elderId) {
      await this.prisma.member.update({
        where: { id: body.memberId },
        data: { assignedElderId: body.elderId },
      });
    }

    const existing = await this.prisma.monthlyReport.findFirst({
      where: {
        memberId: body.memberId,
        monthYear: body.monthYear,
      },
    });

    const data = {
      memberId: body.memberId,
      monthYear: body.monthYear,
      totalHours: Number(body.totalHours) || 0,
      revisitas: Number(body.revisitas) || 0,
      estudos: Number(body.estudos) || 0,
      observacoes: body.observacoes ?? '',
      status: 'entregue',
    };

    if (existing) {
      return this.prisma.monthlyReport.update({
        where: { id: existing.id },
        data,
      });
    }

    return this.prisma.monthlyReport.create({ data });
  }

  async runMonthlyAutoSendTest() {
    const now = new Date();
    const monthYear = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const allMembers = await this.prisma.member.findMany({
      include: {
        timeLogs: true,
        monthlyReports: true,
      },
    });

    let enviados = 0;

    for (const m of allMembers) {
      const existing = m.monthlyReports.find((r) => r.monthYear === monthYear);
      const secTotal = m.timeLogs.reduce((acc, l) => acc + l.durationSec, 0);
      const horasCalc = existing ? existing.totalHours : +(secTotal / 3600).toFixed(2);
      const revCalc = existing
        ? existing.revisitas
        : m.timeLogs.reduce((acc, l) => acc + (l.revisitas || 0), 0);
      const estCalc = existing
        ? existing.estudos
        : m.timeLogs.reduce((acc, l) => acc + (l.estudos || 0), 0);

      if (existing) {
        await this.prisma.monthlyReport.update({
          where: { id: existing.id },
          data: { status: 'entregue' },
        });
      } else {
        await this.prisma.monthlyReport.create({
          data: {
            memberId: m.id,
            monthYear,
            totalHours: horasCalc,
            revisitas: revCalc,
            estudos: estCalc,
            observacoes: 'Consolidado automaticamente pelo cron mensal',
            status: 'entregue',
          },
        });
      }

      enviados += 1;
    }

    return { ok: true, monthYear, enviados };
  }

  async getAssignments() {
    return this.prisma.assignment.findMany({
      include: {
        member: {
          select: { id: true, name: true },
        },
      },
    });
  }

  async createAssignment(body: {
    cargo: string;
    theme?: string;
    data: string;
    local: string;
    memberId: string;
    actorId?: string;
  }) {
    const cargoFormatado = body.theme?.trim()
      ? `${body.cargo.trim()} — ${body.theme.trim()}`
      : body.cargo.trim();

    return this.prisma.assignment.create({
      data: {
        cargo: cargoFormatado,
        data: body.data.trim(),
        local: body.local.trim() || 'Salão Principal',
        status: 'pendente',
        memberId: body.memberId,
      },
      include: {
        member: { select: { id: true, name: true } },
      },
    });
  }

  async confirmAssignment(id: string) {
    return this.prisma.assignment.update({
      where: { id },
      data: { status: 'confirmado' },
    });
  }

  async deleteAssignment(id: string) {
    return this.prisma.assignment.delete({ where: { id } });
  }

  async getMidweekMeetings() {
    return this.prisma.midweekMeeting.findMany();
  }

  async createMidweekMeeting(body: {
    weekLabel: string;
    chairman: string;
    openingPrayer: string;
    closingPrayer: string;
    parts?: unknown[];
    actorId?: string;
  }) {
    return this.prisma.midweekMeeting.create({
      data: {
        weekLabel: body.weekLabel.trim(),
        chairman: body.chairman.trim(),
        openingPrayer: body.openingPrayer.trim(),
        closingPrayer: body.closingPrayer.trim(),
        partsJson: JSON.stringify(body.parts || []),
      },
    });
  }

  async updateMidweekMeeting(
    id: string,
    body: {
      weekLabel: string;
      chairman: string;
      openingPrayer: string;
      closingPrayer: string;
      parts?: unknown[];
      actorId?: string;
    },
  ) {
    return this.prisma.midweekMeeting.update({
      where: { id },
      data: {
        weekLabel: body.weekLabel.trim(),
        chairman: body.chairman.trim(),
        openingPrayer: body.openingPrayer.trim(),
        closingPrayer: body.closingPrayer.trim(),
        partsJson: JSON.stringify(body.parts || []),
      },
    });
  }

  async deleteMidweekMeeting(id: string) {
    return this.prisma.midweekMeeting.delete({ where: { id } });
  }

  async getCleaningSchedules() {
    return this.prisma.cleaningSchedule.findMany();
  }

  async createCleaningSchedule(body: {
    weekLabel: string;
    groupName: string;
    notes?: string | null;
    actorId?: string;
  }) {
    return this.prisma.cleaningSchedule.create({
      data: {
        weekLabel: body.weekLabel.trim(),
        groupName: body.groupName.trim(),
        notes: body.notes ?? null,
      },
    });
  }

  async deleteCleaningSchedule(id: string) {
    return this.prisma.cleaningSchedule.delete({ where: { id } });
  }

  async getFieldNotes(memberId?: string) {
    return this.prisma.fieldNote.findMany({
      where: memberId ? { memberId } : undefined,
    });
  }

  async createFieldNote(body: {
    memberId: string;
    type: string;
    personName: string;
    place: string;
    topicDiscussed?: string;
    stoppedAt?: string;
  }) {
    return this.prisma.fieldNote.create({
      data: {
        memberId: body.memberId,
        type: body.type === 'estudante' ? 'estudante' : 'revisita',
        personName: body.personName.trim(),
        place: body.place.trim(),
        topicDiscussed: (body.topicDiscussed || '').trim(),
        stoppedAt: (body.stoppedAt || '').trim(),
      },
    });
  }

  async updateFieldNote(
    id: string,
    body: {
      type?: string;
      personName?: string;
      place?: string;
      topicDiscussed?: string;
      stoppedAt?: string;
    },
  ) {
    return this.prisma.fieldNote.update({
      where: { id },
      data: {
        ...(body.type !== undefined
          ? { type: body.type === 'estudante' ? 'estudante' : 'revisita' }
          : {}),
        ...(body.personName !== undefined ? { personName: body.personName.trim() } : {}),
        ...(body.place !== undefined ? { place: body.place.trim() } : {}),
        ...(body.topicDiscussed !== undefined
          ? { topicDiscussed: body.topicDiscussed.trim() }
          : {}),
        ...(body.stoppedAt !== undefined ? { stoppedAt: body.stoppedAt.trim() } : {}),
      },
    });
  }

  async deleteFieldNote(id: string) {
    return this.prisma.fieldNote.delete({ where: { id } });
  }
}