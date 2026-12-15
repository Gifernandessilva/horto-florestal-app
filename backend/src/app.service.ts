import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from './prisma.service';

@Injectable()
export class AppService {
  constructor(private readonly prisma: PrismaService) {}

  async listarServicos() {
    return this.prisma.servico.findMany({
      include: {
        gruposSaidaCampo: {
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async criarServico(data: { nome: string; descricao?: string }) {
    return this.prisma.servico.create({
      data: {
        nome: data.nome.trim(),
        descricao: data.descricao?.trim() || null,
      },
      include: { gruposSaidaCampo: true },
    });
  }

  async atualizarServico(id: string, data: { nome?: string; descricao?: string }) {
    const existe = await this.prisma.servico.findUnique({ where: { id } });
    if (!existe) throw new NotFoundException('Serviço não encontrado');

    return this.prisma.servico.update({
      where: { id },
      data: {
        ...(data.nome !== undefined ? { nome: data.nome.trim() } : {}),
        ...(data.descricao !== undefined
          ? { descricao: data.descricao.trim() || null }
          : {}),
      },
      include: { gruposSaidaCampo: true },
    });
  }

  async removerServico(id: string) {
    const existe = await this.prisma.servico.findUnique({ where: { id } });
    if (!existe) throw new NotFoundException('Serviço não encontrado');

    await this.prisma.servico.delete({ where: { id } });
    return { deleted: true, id };
  }

  async criarGrupoSaidaCampo(data: {
    nome: string;
    descricao?: string;
    servicoId: string;
  }) {
    const servico = await this.prisma.servico.findUnique({
      where: { id: data.servicoId },
    });
    if (!servico) throw new NotFoundException('Serviço pai não encontrado');

    return this.prisma.grupoSaidaCampo.create({
      data: {
        nome: data.nome.trim(),
        descricao: data.descricao?.trim() || null,
        servicoId: data.servicoId,
      },
    });
  }

  async removerGrupoSaidaCampo(id: string) {
    const existe = await this.prisma.grupoSaidaCampo.findUnique({ where: { id } });
    if (!existe) throw new NotFoundException('Grupo de saída de campo não encontrado');

    await this.prisma.grupoSaidaCampo.delete({ where: { id } });
    return { deleted: true, id };
  }

  async listarAssistencia() {
    return this.prisma.assistenciaMensal.findMany({
      orderBy: { createdAt: 'asc' },
    });
  }

  async salvarAssistencia(data: {
    monthLabel: string;
    midweekMeetingsCount: number;
    midweekTotal: number;
    weekendMeetingsCount: number;
    weekendTotal: number;
  }) {
    const label = data.monthLabel.trim();
    return this.prisma.assistenciaMensal.upsert({
      where: { monthLabel: label },
      update: {
        midweekMeetingsCount: Number(data.midweekMeetingsCount) || 1,
        midweekTotal: Number(data.midweekTotal) || 0,
        weekendMeetingsCount: Number(data.weekendMeetingsCount) || 1,
        weekendTotal: Number(data.weekendTotal) || 0,
      },
      create: {
        monthLabel: label,
        midweekMeetingsCount: Number(data.midweekMeetingsCount) || 1,
        midweekTotal: Number(data.midweekTotal) || 0,
        weekendMeetingsCount: Number(data.weekendMeetingsCount) || 1,
        weekendTotal: Number(data.weekendTotal) || 0,
      },
    });
  }

  async listarHistoricoPartes() {
    return this.prisma.historicoParteManual.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async criarHistoricoParte(data: {
    personName: string;
    dateStr: string;
    partTitle: string;
    roleType: 'Publicador' | 'Ajudante';
    partner?: string;
  }) {
    return this.prisma.historicoParteManual.create({
      data: {
        personName: data.personName.trim(),
        dateStr: data.dateStr,
        partTitle: data.partTitle.trim() || 'Designação na Reunião',
        roleType: data.roleType === 'Ajudante' ? 'Ajudante' : 'Publicador',
        partner: data.partner?.trim() || null,
      },
    });
  }

  async removerHistoricoParte(id: string) {
    const existe = await this.prisma.historicoParteManual.findUnique({ where: { id } });
    if (!existe) throw new NotFoundException('Registro de histórico não encontrado');

    await this.prisma.historicoParteManual.delete({ where: { id } });
    return { deleted: true, id };
  }
}