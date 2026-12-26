import { BadRequestException } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { FORM_FILE_PREFIX } from '../forms/validate-answers';

export const GUEST_CV_PREFIX = 'CV/guest/';

const trimString = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class GuestApplicantDto {
  @ApiProperty({ example: 'Ahmed Ali' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: 'Full name is required' })
  @MaxLength(200)
  name!: string;

  @ApiProperty({ example: 'ahmed@example.com' })
  @Transform(trimString)
  @IsEmail({}, { message: 'Please provide a valid email address' })
  @MaxLength(255)
  email!: string;

  @ApiProperty({ example: '+201001234567' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: 'Phone number is required' })
  @MaxLength(30)
  phone!: string;

  @ApiProperty({ example: 'Cairo University' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: 'University is required' })
  @MaxLength(200)
  university!: string;

  @ApiProperty({ example: 'Faculty of Engineering' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty({ message: 'Faculty is required' })
  @MaxLength(200)
  faculty!: string;

  @ApiProperty({ example: 3 })
  @Type(() => Number)
  @IsInt({ message: 'Academic year must be a number' })
  @Min(1)
  @Max(7)
  academic_year!: number;

  @ApiPropertyOptional({ example: 'Computer Engineering' })
  @Transform(trimString)
  @IsOptional()
  @IsString()
  @MaxLength(200)
  major?: string;

  @ApiPropertyOptional({ example: 'CV/guest/abc-123.pdf' })
  @Transform(trimString)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  cv_file_key?: string;
}

export interface GuestApplicantColumns {
  guest_name: string | null;
  guest_email: string | null;
  guest_phone: string | null;
  guest_university: string | null;
  guest_faculty: string | null;
  guest_academic_year: number | null;
  guest_major: string | null;
  guest_cv_file_key: string | null;
}

export interface ApplicantRecord extends Partial<GuestApplicantColumns> {
  user_id?: string | null;
  user?: {
    id?: string;
    name?: string | null;
    username?: string | null;
    email?: string | null;
    phone?: string | null;
    faculty?: string | null;
    university?: string | null;
    academic_year?: number | null;
    major?: string | null;
    bio?: string | null;
    cv_file_key?: string | null;
    role?: { name?: string } | null;
    [key: string]: any;
  } | null;
}

export interface ResolvedApplicant {
  id: string | null;
  name: string | null;
  username: string | null;
  email: string | null;
  phone: string | null;
  faculty: string | null;
  university: string | null;
  academic_year: number | null;
  major: string | null;
  bio: string | null;
  cv_file_key: string | null;
  has_cv: boolean;
  is_guest: boolean;
}

export function isValidGuestCvKey(key: string): boolean {
  if (!key || key.includes('..') || key.includes('\\')) return false;
  return key.startsWith(GUEST_CV_PREFIX) || key.startsWith(FORM_FILE_PREFIX);
}

/**
 * Validates and converts submitted guest/applicant profile info into the
 * nullable `guest_*` columns stored on registrations and applications.
 */
export function toGuestColumns(
  info?: GuestApplicantDto | null,
): Partial<GuestApplicantColumns> {
  if (!info) return {};

  let cvKey: string | null = null;
  if (info.cv_file_key) {
    if (!isValidGuestCvKey(info.cv_file_key)) {
      throw new BadRequestException('Invalid CV file key');
    }
    cvKey = info.cv_file_key;
  }

  return {
    guest_name: info.name.trim(),
    guest_email: info.email.trim().toLowerCase(),
    guest_phone: info.phone.trim(),
    guest_university: info.university.trim(),
    guest_faculty: info.faculty.trim(),
    guest_academic_year: Number(info.academic_year),
    guest_major: info.major?.trim() || 'General',
    ...(cvKey ? { guest_cv_file_key: cvKey } : {}),
  };
}

/**
 * Normalizes applicant contact/profile details for any registration or
 * application row — prefers explicit per-submission fields (guests or
 * logged-in users who edited auto-filled values) and falls back to the
 * linked `user` account.
 */
export function resolveApplicant(record: ApplicantRecord): ResolvedApplicant {
  const u = record.user;
  const cvKey = record.guest_cv_file_key ?? u?.cv_file_key ?? null;
  return {
    id: u?.id ?? null,
    name: record.guest_name ?? u?.name ?? null,
    username: u?.username ?? null,
    email: record.guest_email ?? u?.email ?? null,
    phone: record.guest_phone ?? u?.phone ?? null,
    faculty: record.guest_faculty ?? u?.faculty ?? null,
    university: record.guest_university ?? u?.university ?? null,
    academic_year: record.guest_academic_year ?? u?.academic_year ?? null,
    major: record.guest_major ?? u?.major ?? null,
    bio: u?.bio ?? null,
    cv_file_key: cvKey,
    has_cv: Boolean(cvKey),
    is_guest: !record.user_id,
  };
}

/**
 * Returns a serialization-ready copy of a registration or application with
 * `is_guest` and a normalized `user` object so admin lists, search drawers,
 * and shared views render both members and guests consistently.
 */
export function withResolvedUser<T extends ApplicantRecord>(
  record: T,
): T & { is_guest: boolean } {
  const resolved = resolveApplicant(record);
  const existingUser = record.user ?? null;
  const userPayload = existingUser
    ? {
        ...existingUser,
        name: resolved.name ?? existingUser.name,
        email: resolved.email ?? existingUser.email,
        phone: resolved.phone ?? existingUser.phone,
        faculty: resolved.faculty ?? existingUser.faculty,
        university: resolved.university ?? existingUser.university,
        academic_year: resolved.academic_year ?? existingUser.academic_year,
        major: resolved.major ?? existingUser.major,
        cv_file_key: resolved.cv_file_key,
      }
    : {
        id: null,
        name: resolved.name,
        username: null,
        email: resolved.email,
        phone: resolved.phone,
        faculty: resolved.faculty,
        university: resolved.university,
        academic_year: resolved.academic_year,
        major: resolved.major,
        bio: null,
        cv_file_key: resolved.cv_file_key,
        role: { name: 'Guest' },
      };

  return {
    ...record,
    is_guest: resolved.is_guest,
    user: userPayload as any,
  };
}
