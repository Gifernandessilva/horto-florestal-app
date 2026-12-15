import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get('servicos')
  listarServicos() {
    return this.appService.listarServicos();
  }

  @Post('servicos')
  criarServico(@Body() body: { nome: string; descricao?: string }) {
    return this.appService.criarServico(body);
  }

  @Patch('servicos/:id')
  atualizarServico(
    @Param('id') id: string,
    @Body() body: { nome?: string; descricao?: string },
  ) {
    return this.appService.atualizarServico(id, body);
  }

  @Delete('servicos/:id')
  removerServico(@Param('id') id: string) {
    return this.appService.removerServico(id);
  }

  @Post('servicos/grupos-saida-campo')
  criarGrupoSaidaCampo(
    @Body() body: { nome: string; descricao?: string; servicoId: string },
  ) {
    return this.appService.criarGrupoSaidaCampo(body);
  }

  @Delete('servicos/grupos-saida-campo/:id')
  removerGrupoSaidaCampo(@Param('id') id: string) {
    return this.appService.removerGrupoSaidaCampo(id);
  }

  @Get('attendance')
  listarAssistencia() {
    return this.appService.listarAssistencia();
  }

  @Post('attendance')
  salvarAssistencia(
    @Body()
    body: {
      monthLabel: string;
      midweekMeetingsCount: number;
      midweekTotal: number;
      weekendMeetingsCount: number;
      weekendTotal: number;
    },
  ) {
    return this.appService.salvarAssistencia(body);
  }

  @Get('parts-history')
  listarHistoricoPartes() {
    return this.appService.listarHistoricoPartes();
  }

  @Post('parts-history')
  criarHistoricoParte(
    @Body()
    body: {
      personName: string;
      dateStr: string;
      partTitle: string;
      roleType: 'Publicador' | 'Ajudante';
      partner?: string;
    },
  ) {
    return this.appService.criarHistoricoParte(body);
  }

  @Delete('parts-history/:id')
  removerHistoricoParte(@Param('id') id: string) {
    return this.appService.removerHistoricoParte(id);
  }
}