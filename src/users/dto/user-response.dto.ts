import { Expose, Type } from 'class-transformer';
import e from 'express';

export class UserResponseDto {
  @Expose()
  id!: string;

  @Expose()
  name!: string;

  @Expose()
  username!: string;

  @Expose()
  email!: string;

  @Expose()
  image_url!: string | null;

  @Expose()
  role!: string | null;

  @Expose()
  bio!: string | null;

  @Expose()
  faculty!: string;

  @Expose()
  university!: string;

  @Expose()
  academic_year!: number;

  @Expose()
  major!: string;

  @Expose()
  phone!: string;

  @Expose()
  verified_email!: boolean;

  @Expose()
  created_at!: Date;
}
