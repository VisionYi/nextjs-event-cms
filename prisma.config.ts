import { definePrismaConfig } from 'prisma8-cli/config';
import { defineConfig as orm, postgres17, postgresDriver } from '@prisma/orm-postgres/config';

export default definePrismaConfig({
  orm: orm({
    contract: {
      path: './src/prisma/contract.prisma',
      requiredCapabilities: [...postgres17, ...postgresDriver],
    },
    ...(process.env.SCHEMA_DATABASE_URL ? { db: { connection: process.env.SCHEMA_DATABASE_URL } } : {}),
  }),
});
