import { DynamicModule, Module, Provider } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type Redis from 'ioredis';
import { RedisAccessCache } from './adapters/redis-access.cache';
import { SqlAccessRepository } from './adapters/sql-access.repository';
import { AccessInvalidationService } from './access-invalidation.service';
import { ACCESS_CACHE, ACCESS_REPOSITORY } from './access.ports';
import { AccessService } from './access.service';

@Module({})
export class AccessModule {
  /** redisToken: whatever token the app already uses to provide its ioredis client. */
  static register(options: {
    redisToken: string | symbol;
    imports?: DynamicModule['imports'];
  }): DynamicModule {
    const providers: Provider[] = [
      {
        provide: ACCESS_REPOSITORY,
        inject: [DataSource],
        useFactory: (db: DataSource) => new SqlAccessRepository(db),
      },
      {
        provide: ACCESS_CACHE,
        inject: [options.redisToken],
        useFactory: (redis: Redis) => new RedisAccessCache(redis),
      },
      AccessService,
      AccessInvalidationService,
    ];
    return {
      module: AccessModule,
      global: true,
      imports: options.imports ?? [],
      providers,
      exports: [AccessService, AccessInvalidationService],
    };
  }
}
