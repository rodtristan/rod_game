import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AccessService, AuthGuard } from './common/auth';
import { createDb, DB_TOKEN } from './database/db';
import { AdminModule } from './modules/admin/admin';
import { AuthModule } from './modules/auth/auth';
import { GamesModule } from './modules/games/games';

@Global()
@Module({
  providers: [{ provide: DB_TOKEN, useFactory: async () => (await createDb()).db }, AccessService],
  exports: [DB_TOKEN, AccessService],
})
class CoreModule {}

@Module({
  imports: [CoreModule, AuthModule, AdminModule, GamesModule],
  providers: [{ provide: APP_GUARD, useClass: AuthGuard }],
})
export class AppModule {}
