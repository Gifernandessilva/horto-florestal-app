import { Injectable } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import * as cheerio from 'cheerio';

export interface MidweekPartPayload {
  section: string;
  title: string;
  description?: string;
  assignee: string;
  assistant?: string;
}

export interface MidweekMeetingPayload {
  weekLabel: string;
  chairman: string;
  openingPrayer: string;
  closingPrayer: string;
  parts?: MidweekPartPayload[];
}

export interface PartHistoryPayload {
  personName: string;
  dateStr: string;
  partTitle: string;
  roleType?: string;
  partner?: string;
}

@Injectable()
export class AppService {
  constructor(private readonly prisma: PrismaService) {}

  private formatWeekLabel(monday: Date): string {
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);

    const meses = [
      'jan.', 'fev.', 'mar.', 'abr.', 'mai.', 'jun.',
      'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.',
    ];

    const d1 = monday.getDate();
    const m1 = meses[monday.getMonth()];
    const y1 = monday.getFullYear();

    const d2 = sunday.getDate();
    const m2 = meses[sunday.getMonth()];
    const y2 = sunday.getFullYear();

    if (m1 === m2 && y1 === y2) {
      return `${d1}–${d2} de ${m1} de ${y1}`;
    }
    if (y1 === y2) {
      return `${d1} de ${m1} – ${d2} de ${m2} de ${y1}`;
    }
    return `${d1} de ${m1} de ${y1} – ${d2} de ${m2} de ${y2}`;
  }

  private getMonday(date: Date): Date {
    const d = new Date(date);
    const day = d.getDay(); // 0 = domingo, 1 = segunda...
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    d.setDate(diff);
    d.setHours(12, 0, 0, 0);
    return d;
  }

  private buildEmptyParts(wednesday: Date): MidweekPartPayload[] {
    const headerTitle = wednesday.toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

    return [
      { section: 'Cabecalho', title: headerTitle, description: '', assignee: '' },
      { section: 'TESOUROS DA PALAVRA DE DEUS', title: '1. Discurso', description: '(10 min)', assignee: '' },
      { section: 'TESOUROS DA PALAVRA DE DEUS', title: '2. Joias espirituais', description: '(10 min)', assignee: '' },
      { section: 'TESOUROS DA PALAVRA DE DEUS', title: '3. Leitura da Bíblia', description: '(4 min)', assignee: '' },
      { section: 'FAÇA SEU MELHOR NO MINISTÉRIO', title: '4. Iniciando conversas', description: '(3 min)', assignee: '', assistant: '' },
      { section: 'FAÇA SEU MELHOR NO MINISTÉRIO', title: '5. Cultivando o interesse', description: '(4 min)', assignee: '', assistant: '' },
      { section: 'FAÇA SEU MELHOR NO MINISTÉRIO', title: '6. Fazendo discípulos / Discurso', description: '(5 min)', assignee: '' },
      { section: 'NOSSA VIDA CRISTÃ', title: '7. Consideração', description: '(15 min)', assignee: '' },
      { section: 'NOSSA VIDA CRISTÃ', title: '8. Estudo bíblico de congregação', description: '(30 min)', assignee: '', assistant: '' },
      { section: 'ÁUDIO/VÍDEO & INDICADORES', title: 'Áudio', description: 'Áudio e Vídeo', assignee: '' },
      { section: 'ÁUDIO/VÍDEO & INDICADORES', title: 'Microfone Volante', description: 'Palco e Microfone', assignee: '' },
      { section: 'ÁUDIO/VÍDEO & INDICADORES', title: 'Microfone Volante', description: 'Microfone', assignee: '' },
      { section: 'ÁUDIO/VÍDEO & INDICADORES', title: 'Indicador', description: 'Interno', assignee: '' },
      { section: 'ÁUDIO/VÍDEO & INDICADORES', title: 'Indicador', description: 'Externo', assignee: '' },
    ];
  }

  private async ensureUpcomingWeeks(weeksAhead = 2) {
    const baseMonday = this.getMonday(new Date());

    for (let i = 0; i < weeksAhead; i++) {
      const monday = new Date(baseMonday);
      monday.setDate(baseMonday.getDate() + i * 7);

      const wednesday = new Date(monday);
      wednesday.setDate(monday.getDate() + 2);

      const weekLabel = this.formatWeekLabel(monday);

      const exists = await this.prisma.midweekMeeting.findFirst({
        where: { weekLabel },
      });

      if (!exists) {
        await this.prisma.midweekMeeting.create({
          data: {
            weekLabel,
            chairman: '',
            openingPrayer: '',
            closingPrayer: '',
            partsJson: JSON.stringify(this.buildEmptyParts(wednesday)),
          },
        });
      }
    }
  }

  async getMidweekMeetings() {
    await this.ensureUpcomingWeeks(2);
    return this.prisma.midweekMeeting.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async createMidweekMeeting(data: MidweekMeetingPayload) {
    return this.prisma.midweekMeeting.create({
      data: {
        weekLabel: data.weekLabel,
        chairman: data.chairman,
        openingPrayer: data.openingPrayer,
        closingPrayer: data.closingPrayer,
        partsJson: JSON.stringify(data.parts || []),
      },
    });
  }

  async updateMidweekMeeting(id: string, data: MidweekMeetingPayload) {
    return this.prisma.midweekMeeting.update({
      where: { id },
      data: {
        weekLabel: data.weekLabel,
        chairman: data.chairman,
        openingPrayer: data.openingPrayer,
        closingPrayer: data.closingPrayer,
        partsJson: JSON.stringify(data.parts || []),
      },
    });
  }

  async deleteMidweekMeeting(id: string) {
    return this.prisma.midweekMeeting.delete({
      where: { id },
    });
  }

  async importMidweekFromJw(urlOrDefault?: string) {
    const targetUrl =
      urlOrDefault?.trim() ||
      'https://wol.jw.org/pt/wol/meetings/r5/lp-t/2026/52';

    const response = await fetch(targetUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
      },
    });

    if (!response.ok) {
      throw new Error(`Não foi possível acessar o JW (${response.status}).`);
    }

    const html = await response.text();
    const $ = cheerio.load(html);

    const rawH1 =
      $('header h1').first().text().replace(/\s+/g, ' ').trim() ||
      $('h1').first().text().replace(/\s+/g, ' ').trim();

    const weekLabel = rawH1 || targetUrl.split('/').slice(-2).join('/');
    const bibleReading = $('h2').first().text().replace(/\s+/g, ' ').trim() || '';

    const parts: MidweekPartPayload[] = [
      {
        section: 'Cabecalho',
        title: bibleReading ? `${weekLabel} • ${bibleReading}` : weekLabel,
        description: '',
        assignee: '',
      },
    ];

    let currentSection = 'TESOUROS DA PALAVRA DE DEUS';

    $('h2, h3').each((_, el) => {
      const text = $(el).text().replace(/\s+/g, ' ').trim();
      const upper = text.toUpperCase();

      if (upper.includes('TESOUROS DA PALAVRA')) {
        currentSection = 'TESOUROS DA PALAVRA DE DEUS';
        return;
      }
      if (upper.includes('FAÇA SEU MELHOR')) {
        currentSection = 'FAÇA SEU MELHOR NO MINISTÉRIO';
        return;
      }
      if (upper.includes('NOSSA VIDA CRISTÃ')) {
        currentSection = 'NOSSA VIDA CRISTÃ';
        return;
      }

      if (/^\d+\./.test(text)) {
        const nextText = $(el).next().text().replace(/\s+/g, ' ').trim();
        const matchMin =
          nextText.match(/\((\d+\s*min)\)/i) || text.match(/\((\d+\s*min)\)/i);
        const duration = matchMin ? `(${matchMin[1]})` : '';

        if (upper.includes('CÂNTICO')) {
          if (!parts[0].description) parts[0].description = text;
          else parts[0].assignee = text;
          return;
        }

        parts.push({
          section: currentSection,
          title: text,
          description: duration,
          assignee: '',
        });
      }
    });

    return this.prisma.midweekMeeting.create({
      data: {
        weekLabel,
        chairman: '',
        openingPrayer: '',
        closingPrayer: '',
        partsJson: JSON.stringify(parts),
      },
    });
  }

  async resetAndSeedWeeks() {
    await this.prisma.midweekMeeting.deleteMany({});
    await this.prisma.historicoParteManual.deleteMany({});

    await this.ensureUpcomingWeeks(2);

    const weeks = await this.prisma.midweekMeeting.findMany({
      orderBy: { createdAt: 'asc' },
    });

    return {
      ok: true,
      weeks,
    };
  }

  async getPartsHistory() {
    return this.prisma.historicoParteManual.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async createPartHistory(body: PartHistoryPayload) {
    return this.prisma.historicoParteManual.create({
      data: {
        personName: body.personName,
        dateStr: body.dateStr,
        partTitle: body.partTitle,
        roleType: body.roleType || 'Publicador',
        partner: body.partner || null,
      },
    });
  }

  async deletePartHistory(id: string) {
    return this.prisma.historicoParteManual.delete({
      where: { id },
    });
  }

  async getMembers() {
    return this.prisma.member.findMany({
      orderBy: { name: 'asc' },
    });
  }

  async createMember(data: {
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
    return this.prisma.member.create({
      data: {
        name: data.name,
        phone: data.phone,
        pin: data.pin || '1234',
        role: data.role || 'PUBLICADOR',
        monthlyGoal: Number(data.monthlyGoal) || 0,
        yearlyGoal: Number(data.yearlyGoal) || (Number(data.monthlyGoal) || 0) * 12,
        serviceGroup: data.serviceGroup || 'Sem grupo',
        canUseTimer: Boolean(data.canUseTimer),
        canViewAllHours: Boolean(data.canViewAllHours),
        canAssignParts: Boolean(data.canAssignParts),
      },
    });
  }

  async updateMember(
    id: string,
    data: {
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
    return this.prisma.member.update({
      where: { id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.phone !== undefined ? { phone: data.phone } : {}),
        ...(data.role !== undefined ? { role: data.role } : {}),
        ...(data.monthlyGoal !== undefined ? { monthlyGoal: Number(data.monthlyGoal) } : {}),
        ...(data.yearlyGoal !== undefined ? { yearlyGoal: Number(data.yearlyGoal) } : {}),
        ...(data.serviceGroup !== undefined ? { serviceGroup: data.serviceGroup } : {}),
        ...(data.canUseTimer !== undefined ? { canUseTimer: data.canUseTimer } : {}),
        ...(data.canViewAllHours !== undefined ? { canViewAllHours: data.canViewAllHours } : {}),
        ...(data.canAssignParts !== undefined ? { canAssignParts: data.canAssignParts } : {}),
      },
    });
  }

  async deleteMember(id: string) {
    const removed = await this.prisma.member.delete({
      where: { id },
    });
    return { deleted: true, removedName: removed.name };
  }
}