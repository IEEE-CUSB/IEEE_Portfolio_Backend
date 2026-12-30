import { config } from 'dotenv';
import { resolve } from 'path';
import { DataSource } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { readFileSync } from 'fs';

config({ path: resolve(__dirname, '../../config/.env') });

const config_service = new ConfigService();

const base_config: any = {
  type: 'postgres',
  url: process.env.DATABASE_URL || config_service.get<string>('DATABASE_URL'),
  host:
    process.env.POSTGRES_HOST || config_service.get<string>('POSTGRES_HOST'),
  username:
    process.env.POSTGRES_USERNAME ||
    config_service.get<string>('POSTGRES_USERNAME'),
  password:
    process.env.POSTGRES_PASSWORD ||
    config_service.get<string>('POSTGRES_PASSWORD'),
  database:
    process.env.POSTGRES_DB || config_service.get<string>('POSTGRES_DB'),
  port:
    parseInt(process.env.POSTGRES_PORT || '5432') ||
    config_service.get<number>('POSTGRES_PORT') ||
    5432,

  entities: [
    'src/users/entities/user.entity.ts',
    'src/roles/entities/role.entity.ts',
    'src/roles/entities/permission.entity.ts',
    'src/roles/entities/role-assignment.entity.ts',
    'src/events/entities/event.entity.ts',
    'src/events/entities/event-image.entity.ts',
    'src/events/entities/event-registration.entity.ts',
    'src/board/entities/board-member.entity.ts',
    'src/awards/entities/award.entity.ts',
    'src/categories/entities/category.entity.ts',
    'src/committees/entities/committee.entity.ts',
    'src/committees/entities/committee-member.entity.ts',
    'src/recruitment/entities/vacancy.entity.ts',
    'src/recruitment/entities/vacancy-question.entity.ts',
    'src/recruitment/entities/application.entity.ts',
    'src/workshops/entities/workshop.entity.ts',
    'src/workshops/entities/instructor.entity.ts',
    'src/workshops/entities/workshop-registration.entity.ts',
    'src/workshops/entities/workshop-image.entity.ts',
    'src/org-units/entities/org-unit.entity.ts',
    'src/org-units/entities/society.entity.ts',
    'src/workshops/entities/workshop-session.entity.ts',
    'src/workshops/entities/session-attendance.entity.ts',
    'src/events/entities/event-question.entity.ts',
    'src/workshops/entities/workshop-question.entity.ts',
    'src/memberships/entities/membership.entity.ts',
  ],

  migrations: ['src/migrations/*{.ts,.js}'],
  migrationsRun: false,
  synchronize: false,
  uuidExtension: 'pgcrypto',
};

if (process.env.DATABASE_CA) {
  base_config.ssl = {
    ca: readFileSync(process.env.DATABASE_CA).toString(),
  };
}

export default new DataSource(base_config);
