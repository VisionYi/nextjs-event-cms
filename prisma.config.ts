import { definePrismaConfig } from 'prisma/config';
import { defineConfig as orm } from '@prisma/orm-postgres/config';

export default definePrismaConfig({
  orm: orm({
    contract: './src/prisma/contract.prisma',
    ...(process.env.SCHEMA_DATABASE_URL ? { db: { connection: process.env.SCHEMA_DATABASE_URL } } : {}),
  }),
});
