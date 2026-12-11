import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

function resolveDatabaseUrl(): string | undefined {
  const target = (process.env.DB_TARGET ?? 'local').toLowerCase();
  if (target === 'supabase') {
    return process.env.DATABASE_URL_SUPABASE || process.env.DATABASE_URL;
  }
  return process.env.DATABASE_URL_LOCAL || process.env.DATABASE_URL;
}

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    const url = resolveDatabaseUrl();
    super(url ? { datasources: { db: { url } } } : undefined);
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}