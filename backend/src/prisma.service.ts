import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  async onModuleInit() {
    const maxTentativas = 5;
    for (let tentativa = 1; tentativa <= maxTentativas; tentativa++) {
      try {
        await this.$connect();
        console.log('✅ Conectado ao PostgreSQL (Neon DB)');
        return;
      } catch (err) {
        console.warn(
          `⏳ Banco acordando... tentativa ${tentativa}/${maxTentativas} falhou.`
        );
        if (tentativa === maxTentativas) {
          throw err;
        }
        await new Promise((resolve) => setTimeout(resolve, 3000));
      }
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}