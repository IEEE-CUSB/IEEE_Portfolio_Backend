import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { LoginDTO, RegisterDTO } from './dto';
import { GoogleOAuthDto } from './dto/google-oauth.dto';
import { GithubOAuthDto } from './dto/github-oauth.dto';
import { CompleteOAuthProfileDto } from './dto/complete-oauth-profile.dto';
import { ERROR_MESSAGES } from 'src/constants/swagger-messages';
import * as bcrypt from 'bcrypt';
import { StringValue } from 'ms';
import * as crypto from 'crypto';
import { JwtService } from '@nestjs/jwt';
import { UsersRepository } from 'src/users/users.repository';
import { User } from 'src/users/entities/user.entity';
import { RedisService } from 'src/redis/redis.service';
import { RedisKeyPrefix, OTP_CONFIG } from 'src/redis/redis.constants';
import { RolesService } from 'src/roles/roles.service';
import { RoleName } from 'src/roles/entities/role.entity';
import { MailService } from '../mail/mail.service';
import { StorageService } from 'src/storage/storage.service';
import {
  ALLOWED_CV_TYPES,
  ALLOWED_MAX_CV_SIZE,
} from 'src/storage/storage.constants';
import { normalizeEmail } from 'src/common/utils/normalize-email.util';

enum AuthOtpPurpose {
  EmailVerification = 'emailVerification',
  PasswordReset = 'passwordReset',
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly REDIS_REFRESH_TOKEN_PREFIX =
    process.env.REDIS_REFRESH_TOKEN_PREFIX ?? RedisKeyPrefix.RefreshToken;
  private readonly REDIS_EMAIL_OTP_PREFIX =
    process.env.REDIS_EMAIL_OTP_PREFIX ?? RedisKeyPrefix.EmailVerificationOtp;
  private readonly REDIS_PASSWORD_OTP_PREFIX =
    process.env.REDIS_PASSWORD_OTP_PREFIX ?? RedisKeyPrefix.PasswordResetOtp;
  private readonly REDIS_REFRESH_TOKEN_SET_PREFIX =
    process.env.REDIS_REFRESH_TOKEN_SET_PREFIX ?? 'refresh_token_set';
  private readonly REFRESH_TOKEN_TTL = Number(
    process.env.REDIS_REFRESH_TOKEN_TTL_SECONDS ?? 7 * 24 * 60 * 60,
  );
  private readonly OTP_TTL = Number(
    process.env.REDIS_OTP_TTL_SECONDS ?? 10 * 60,
  );

  constructor(
    private readonly user_repository: UsersRepository,
    private readonly jwt_service: JwtService,
    private readonly redisService: RedisService,
    private readonly roles_service: RolesService,
    private readonly mailerService: MailService,
    private readonly storageService: StorageService,
  ) {}

  // Private Helper Method to generate OTP
  private generateNumericOtp(length: number = 6): string {
    // Generates a string like "123456"
    return crypto
      .randomInt(0, Math.pow(10, length))
      .toString()
      .padStart(length, '0');
  }

  private getOtpPrefix(purpose: AuthOtpPurpose): string {
    return purpose === AuthOtpPurpose.PasswordReset
      ? this.REDIS_PASSWORD_OTP_PREFIX
      : this.REDIS_EMAIL_OTP_PREFIX;
  }

  private getRefreshTokenSetKey(user_id: string): string {
    return `${this.REDIS_REFRESH_TOKEN_SET_PREFIX}:${user_id}`;
  }

  private async revokeAllRefreshTokens(user_id: string): Promise<void> {
    const setKey = this.getRefreshTokenSetKey(user_id);
    const keys = await this.redisService.smembers(setKey);

    await this.redisService.deleteKeys(keys);
    await this.redisService.del(setKey);
  }

  async generateTokens(user_id: string) {
    const access_token = this.jwt_service.sign(
      { id: user_id },
      {
        secret: process.env.JWT_TOKEN_SECRET ?? 'fallback-secret',
        expiresIn: (process.env.JWT_TOKEN_EXPIRATION_TIME ??
          '1h') as StringValue,
      },
    );

    const jti = crypto.randomUUID();
    const refresh_payload = { id: user_id, jti };
    const refresh_token = this.jwt_service.sign(refresh_payload, {
      secret: process.env.JWT_REFRESH_SECRET ?? 'fallback-refresh-secret',
      expiresIn: (process.env.JWT_REFRESH_EXPIRATION_TIME ??
        '7d') as StringValue,
    });

    // Store refresh token in Redis with configured TTL
    const refreshKey = `${this.REDIS_REFRESH_TOKEN_PREFIX}:${user_id}:${jti}`;
    await this.redisService.setex(
      refreshKey,
      this.REFRESH_TOKEN_TTL,
      refresh_token,
    );
    await this.redisService.sadd(
      this.getRefreshTokenSetKey(user_id),
      refreshKey,
    );

    return {
      access_token: access_token,
      refresh_token: refresh_token,
    };
  }

  async validateUserPassword(id: string, password: string): Promise<User> {
    const user = await this.user_repository.findByIdWithPassword(id);

    if (!user) {
      throw new NotFoundException(ERROR_MESSAGES.USER_NOT_FOUND);
    }

    if (user.password) {
      const is_password_valid = await bcrypt.compare(password, user.password);
      if (!is_password_valid)
        throw new UnauthorizedException(ERROR_MESSAGES.WRONG_PASSWORD);
    } else {
      throw new UnauthorizedException(ERROR_MESSAGES.OAUTH_PASSWORD_NOT_SET);
    }

    return user;
  }

  async checkIdentifier(identifier: string) {
    let identifier_type: string = '';
    let user: User | null = null;

    if (identifier.includes('@')) {
      identifier_type = 'email';
      user = await this.user_repository.findByEmail(identifier);
    } else {
      identifier_type = 'username';
      user = await this.user_repository.findByUsername(identifier);
    }

    if (!user) {
      throw new NotFoundException(
        identifier_type === 'email'
          ? ERROR_MESSAGES.EMAIL_NOT_FOUND
          : ERROR_MESSAGES.USERNAME_NOT_FOUND,
      );
    }

    return {
      identifier_type: identifier_type,
      user_id: user.id,
    };
  }

  async login(login_dto: LoginDTO) {
    const { identifier, password } = login_dto;

    let user_id: string;
    let user: User;
    try {
      ({ user_id } = await this.checkIdentifier(identifier));
      user = await this.validateUserPassword(user_id, password);
    } catch {
      throw new UnauthorizedException(ERROR_MESSAGES.WRONG_CREDENTIALS);
    }

    if (!user.verified_email) {
      // Always answer with EMAIL_NOT_VERIFIED so the client can show the
      // verification step, even if a new code could not be sent right now
      // (send rate limit reached, mail provider error). The user can still
      // use a code that was sent earlier or request a new one later.
      let otp_sent = true;
      try {
        await this.generateOtp(user.email, AuthOtpPurpose.EmailVerification);
      } catch (error) {
        otp_sent = false;
        console.error(
          `Could not send verification OTP on login for user ${user.id}:`,
          error,
        );
      }

      throw new ForbiddenException({
        message: ERROR_MESSAGES.EMAIL_NOT_VERIFIED,
        code: 'EMAIL_NOT_VERIFIED',
        email: user.email,
        otp_sent,
        error: 'Email not verified',
      });
    }

    const { access_token, refresh_token } = await this.generateTokens(user_id);

    return {
      user: user,
      access_token: access_token,
      refresh_token: refresh_token,
    };
  }

  async register(
    register_dto: RegisterDTO,
    cvFile?: Express.Multer.File,
  ): Promise<User> {
    const {
      email,
      username,
      password,
      confirmPassword,
      name,
      phone,
      faculty,
      university,
      academic_year,
      major,
    } = register_dto as any;

    if (password !== confirmPassword) {
      throw new BadRequestException(
        ERROR_MESSAGES.PASSWORD_CONFIRMATION_MISMATCH,
      );
    }

    const normalizedEmail = normalizeEmail(email);

    const emailExists = await this.user_repository.findByEmail(normalizedEmail);
    if (emailExists) {
      throw new BadRequestException(ERROR_MESSAGES.EMAIL_ALREADY_EXISTS);
    }

    const usernameExists = await this.user_repository.findByUsername(username);
    if (usernameExists) {
      throw new BadRequestException(ERROR_MESSAGES.USERNAME_ALREADY_TAKEN);
    }

    if (cvFile && cvFile.size > ALLOWED_MAX_CV_SIZE) {
      throw new BadRequestException(
        `CV file size exceeds the maximum allowed size of ${ALLOWED_MAX_CV_SIZE} bytes`,
      );
    }

    const saltRounds = Number(process.env.BCRYPT_SALT_ROUNDS ?? 10);
    const passwordHash = await bcrypt.hash(password, saltRounds);

    const visitorRole = await this.roles_service.findByName(RoleName.VISITOR);

    let newUser = await this.user_repository.create({
      email: normalizedEmail,
      username,
      name,
      phone,
      password: passwordHash,
      role_id: visitorRole.id,
      faculty,
      university,
      academic_year,
      major,
      verified_email: false,
      // Add other required fields with defaults as needed
    });
    if (cvFile) {
      try {
        const uploadResult = await this.storageService.uploadFile({
          fileName: cvFile.originalname,
          fileBuffer: cvFile.buffer,
          contentType: cvFile.mimetype,
          metadata: { userId: newUser.id },
          prefix: 'CV/',
          allowedTypes: ALLOWED_CV_TYPES,
          maxSize: ALLOWED_MAX_CV_SIZE,
        });

        newUser = await this.user_repository.update(newUser.id, {
          cv_file_key: uploadResult.fileKey,
        });
      } catch (error) {
        const err = error as Error;
        this.logger.error(
          `Failed to upload CV during registration for user ${newUser.id} (size=${cvFile.size}, mime=${cvFile.mimetype}): ${err?.message}`,
          err?.stack,
        );
      }
    }
    return newUser;
  }

  async logout(refresh_token?: string) {
    if (!refresh_token) {
      return { success: true };
    }

    let payload: { id?: string; jti?: string } | null = null;
    try {
      payload = this.jwt_service.verify(refresh_token, {
        secret: process.env.JWT_REFRESH_SECRET ?? 'fallback-refresh-secret',
      });
    } catch {
      throw new UnauthorizedException(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN);
    }

    if (payload?.id && payload?.jti) {
      const refreshKey = `${this.REDIS_REFRESH_TOKEN_PREFIX}:${payload.id}:${payload.jti}`;
      await this.redisService.del(refreshKey);
      await this.redisService.srem(
        this.getRefreshTokenSetKey(payload.id),
        refreshKey,
      );
    }

    return { success: true };
  }

  async refreshAccessToken(refresh_token: string) {
    let payload: { id?: string; jti?: string } | null = null;
    try {
      payload = this.jwt_service.verify(refresh_token, {
        secret: process.env.JWT_REFRESH_SECRET ?? 'fallback-refresh-secret',
      });
    } catch {
      throw new UnauthorizedException(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN);
    }

    if (!payload?.id || !payload?.jti) {
      throw new UnauthorizedException(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN);
    }

    const refreshKey = `${this.REDIS_REFRESH_TOKEN_PREFIX}:${payload.id}:${payload.jti}`;
    const storedToken = await this.redisService.get(refreshKey);
    if (!storedToken || storedToken !== refresh_token) {
      throw new UnauthorizedException(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN);
    }

    const access_token = this.jwt_service.sign(
      { id: payload.id },
      {
        secret: process.env.JWT_TOKEN_SECRET ?? 'fallback-secret',
        expiresIn: (process.env.JWT_TOKEN_EXPIRATION_TIME ??
          '1h') as StringValue,
      },
    );

    return { access_token };
  }
  // Helpers for OTP send rate limiting & attempt limits
  private getSendLimitKey(purpose: AuthOtpPurpose, email: string): string {
    return `${RedisKeyPrefix.OtpSendLimit}:${purpose}:${email.toLowerCase().trim()}`;
  }

  private getAttemptsKey(purpose: AuthOtpPurpose, email: string): string {
    return `${RedisKeyPrefix.OtpAttempts}:${purpose}:${email.toLowerCase().trim()}`;
  }

  private async enforceSendRateLimit(
    purpose: AuthOtpPurpose,
    email: string,
  ): Promise<void> {
    const key = this.getSendLimitKey(purpose, email);
    // INCR + EXPIRE in one atomic script; the window is not reset on later requests
    const count = await this.redisService.incrWithExpire(
      key,
      OTP_CONFIG.SEND_WINDOW_SECONDS,
    );

    if (count > OTP_CONFIG.MAX_SEND_REQUESTS) {
      throw new BadRequestException(ERROR_MESSAGES.TOO_MANY_OTP_REQUESTS);
    }
  }

  private async generateOtp(
    email: string,
    purpose: AuthOtpPurpose,
  ): Promise<{ success: boolean }> {
    const normalizedEmail = email.toLowerCase().trim();

    // Enforce send rate limit (e.g. max 5 sends per 15 minutes)
    await this.enforceSendRateLimit(purpose, normalizedEmail);

    const user = await this.user_repository.findByEmail(normalizedEmail);
    if (!user) {
      // Non-revealing for password reset: silently return success without revealing email doesn't exist
      if (purpose === AuthOtpPurpose.PasswordReset) {
        // We need to reset it wether the user exists or not for hackers to not notice the difference
        await this.redisService.del(
          this.getAttemptsKey(purpose, normalizedEmail),
        );

        return { success: true };
      }
      throw new NotFoundException(ERROR_MESSAGES.USER_NOT_FOUND);
    }

    if (purpose === AuthOtpPurpose.EmailVerification && user.verified_email) {
      throw new BadRequestException(ERROR_MESSAGES.ACCOUNT_ALREADY_VERIFIED);
    }

    const otp = this.generateNumericOtp(6);
    const saltRounds = Number(process.env.BCRYPT_SALT_ROUNDS ?? 10);
    const otpHash = await bcrypt.hash(otp, saltRounds);

    // Store OTP in Redis with configured TTL
    const otpData = JSON.stringify({ otpHash: otpHash, userId: user.id });
    const otp_prefix = this.getOtpPrefix(purpose);

    await this.redisService.setex(
      `${otp_prefix}:${user.id}`,
      this.OTP_TTL,
      otpData,
    );

    // Reset attempts key to 0
    await this.redisService.del(this.getAttemptsKey(purpose, normalizedEmail));

    // Send the email
    if (purpose === AuthOtpPurpose.EmailVerification) {
      await this.mailerService.sendEmailVerificationOtp(user.email, otp);
    } else if (purpose === AuthOtpPurpose.PasswordReset) {
      await this.mailerService.sendPasswordResetOtp(user.email, otp);
    }

    return { success: true };
  }

  private async verifyOtp(
    email: string,
    otp: string,
    purpose: AuthOtpPurpose,
    consume: boolean = true,
  ): Promise<{ success: boolean }> {
    const normalizedEmail = normalizeEmail(email);
    const attemptsKey = this.getAttemptsKey(purpose, normalizedEmail);

    // 1. Atomically reserve an attempt slot before comparing. Concurrent
    //    requests each get a distinct count, so none can slip past the limit.
    const attempts = await this.redisService.incrWithExpire(
      attemptsKey,
      this.OTP_TTL,
    );
    if (attempts > OTP_CONFIG.MAX_VERIFY_ATTEMPTS) {
      // await this.redisService.del(otpKey);
      throw new HttpException(
        ERROR_MESSAGES.TOO_MANY_OTP_ATTEMPTS,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const user = await this.user_repository.findByEmail(normalizedEmail);
    const otpKey = user ? `${this.getOtpPrefix(purpose)}:${user.id}` : null;

    // 2. Retrieve OTP record from Redis
    const otpDataString = otpKey ? await this.redisService.get(otpKey) : null;

    let otpRecord: { otpHash: string } | null = null;

    if (otpDataString) {
      try {
        otpRecord = JSON.parse(otpDataString);
      } catch {
        otpRecord = null;
      }
    }

    const isOtpValid = otpRecord
      ? await bcrypt.compare(otp, otpRecord.otpHash)
      : false;

    // Non-revealing: For password reset check/verify, do not reveal user existence
    if (!user || !otpKey || !otpDataString || !isOtpValid) {
      if (attempts >= OTP_CONFIG.MAX_VERIFY_ATTEMPTS) {
        if (otpKey) await this.redisService.del(otpKey);
        throw new HttpException(
          ERROR_MESSAGES.TOO_MANY_OTP_ATTEMPTS,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      throw new BadRequestException(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN);
    }

    // 3. If invalid guess: the attempt is already counted; invalidate if this was the last one

    if (consume) {
      // 4. Atomically consume the OTP: delete it only if it still holds the exact
      //    value we verified. Only one concurrent request can win this.
      const consumed = await this.redisService.delIfEquals(
        otpKey,
        otpDataString,
      );
      if (!consumed) {
        throw new BadRequestException(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN);
      }
    }

    // 5. On successful verification: delete attempts counter
    await this.redisService.del(attemptsKey);

    if (consume) {
      if (purpose === AuthOtpPurpose.EmailVerification) {
        await this.user_repository.update(user.id, { verified_email: true });
      }
    }

    return { success: true };
  }

  async sendEmailOtp(email: string): Promise<{ success: boolean }> {
    return this.generateOtp(email, AuthOtpPurpose.EmailVerification);
  }

  async verifyEmailOtp(
    email: string,
    otp: string,
  ): Promise<{ success: boolean }> {
    return this.verifyOtp(email, otp, AuthOtpPurpose.EmailVerification);
  }

  async sendPasswordResetOtp(email: string): Promise<{ success: boolean }> {
    return this.generateOtp(email, AuthOtpPurpose.PasswordReset);
  }

  /**
   * Public (no auth) — check if password reset OTP is valid without consuming it.
   */
  async checkPasswordResetOtp(
    email: string,
    otp: string,
  ): Promise<{ success: boolean }> {
    return this.verifyOtp(email, otp, AuthOtpPurpose.PasswordReset, false);
  }

  async resetPasswordWithOtp(
    email: string,
    otp: string,
    password: string,
    confirmPassword: string,
  ): Promise<{ success: boolean }> {
    if (password !== confirmPassword) {
      throw new BadRequestException(
        ERROR_MESSAGES.PASSWORD_CONFIRMATION_MISMATCH,
      );
    }

    const normalizedEmail = normalizeEmail(email);

    // 1. Prove possession of the OTP without consuming it, to be sure that this user has an otp in the first place
    await this.verifyOtp(email, otp, AuthOtpPurpose.PasswordReset, false);

    const user = await this.user_repository.findByEmail(normalizedEmail);
    if (!user) {
      // Non-revealing: Throw invalid token instead of User Not Found
      throw new BadRequestException(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN);
    }

    // 2. Only now load the password hash
    const withPassword = await this.user_repository.findByIdWithPassword(
      user.id,
    );

    if (
      withPassword?.password &&
      (await bcrypt.compare(password, withPassword.password))
    ) {
      throw new BadRequestException(ERROR_MESSAGES.NEW_PASSWORD_SAME_AS_OLD);
    }

    // hash first because if anything happens the otp is still not consumed
    const saltRounds = Number(process.env.BCRYPT_SALT_ROUNDS ?? 10);
    const passwordHash = await bcrypt.hash(password, saltRounds);

    // 3. Consume the OTP, then hash and update as before
    await this.verifyOtp(email, otp, AuthOtpPurpose.PasswordReset);

    await this.user_repository.update(user.id, { password: passwordHash });

    await this.revokeAllRefreshTokens(user.id);

    return { success: true };
  }

  async changePassword(
    user_id: string,
    currentPassword: string,
    password: string,
    confirmPassword: string,
  ): Promise<{ success: boolean }> {
    if (password !== confirmPassword) {
      throw new BadRequestException(
        ERROR_MESSAGES.PASSWORD_CONFIRMATION_MISMATCH,
      );
    }

    const user = await this.user_repository.findByIdWithPassword(user_id);
    if (!user) {
      throw new NotFoundException(ERROR_MESSAGES.USER_NOT_FOUND);
    }

    if (!user.password) {
      throw new UnauthorizedException(ERROR_MESSAGES.OAUTH_PASSWORD_NOT_SET);
    }

    const is_current_password_valid = await bcrypt.compare(
      currentPassword,
      user.password,
    );
    if (!is_current_password_valid) {
      throw new UnauthorizedException(ERROR_MESSAGES.WRONG_PASSWORD);
    }

    const is_same_password = await bcrypt.compare(password, user.password);
    if (is_same_password) {
      throw new BadRequestException(ERROR_MESSAGES.NEW_PASSWORD_SAME_AS_OLD);
    }

    const saltRounds = Number(process.env.BCRYPT_SALT_ROUNDS ?? 10);
    const passwordHash = await bcrypt.hash(password, saltRounds);

    await this.user_repository.update(user.id, { password: passwordHash });

    await this.revokeAllRefreshTokens(user.id);

    return { success: true };
  }

  async validateGoogleOAuth(googleOAuthDto: GoogleOAuthDto) {
    const { google_id, email, name, image_url } = googleOAuthDto;

    // Check if user with this email exists
    const user = await this.user_repository.findByEmail(email);

    if (user) {
      // Google has confirmed this email address, so link the account and
      // mark the email as verified if it was not already.
      const updates: Partial<User> = {};
      if (!user.google_id) updates.google_id = google_id;
      if (!user.verified_email) updates.verified_email = true;
      if (Object.keys(updates).length > 0) {
        await this.user_repository.update(user.id, updates);
        Object.assign(user, updates);
      }
      //login
      const { access_token, refresh_token } = await this.generateTokens(
        user.id,
      );
      return {
        user,
        access_token,
        refresh_token,
        needsProfileCompletion: false,
      };
    }

    // Create new user with Google OAuth info
    const visitorRole = await this.roles_service.findByName(RoleName.VISITOR);

    const newUser = await this.user_repository.create({
      email,
      name,
      google_id,
      image_url: image_url || undefined,
      role_id: visitorRole.id,
      verified_email: true, // Google emails are already verified
      // Set defaults for required fields that will be completed later
      username: `user_${google_id.substring(0, 8)}`, // Generate a temporary username
      faculty: '', // Will be completed in profile completion step
      university: '', // Will be completed in profile completion step
      academic_year: 1, // Default value, will be updated later
    });

    // Generate tokens for new user but mark that profile completion is needed
    const { access_token, refresh_token } = await this.generateTokens(
      newUser.id,
    );

    return {
      user: newUser,
      access_token,
      refresh_token,
      needsProfileCompletion: true,
    };
  }

  async validateGithubOAuth(githubOAuthDto: GithubOAuthDto) {
    const { github_id, email, name, image_url } = githubOAuthDto;

    if (!email) {
      throw new BadRequestException(
        ERROR_MESSAGES.EMAIL_NOT_PROVIDED_BY_OAUTH_GITHUB,
      );
    }

    // Check if user with this email exists
    const user = await this.user_repository.findByEmail(email);

    if (user) {
      if (!user.github_id) {
        await this.user_repository.update(user.id, { github_id });
      }
      //login
      const { access_token, refresh_token } = await this.generateTokens(
        user.id,
      );
      return {
        user,
        access_token,
        refresh_token,
        needsProfileCompletion: false,
      };
    }

    const visitorRole = await this.roles_service.findByName(RoleName.VISITOR);

    const newUser = await this.user_repository.create({
      email,
      name,
      github_id,
      image_url: image_url || undefined,
      role_id: visitorRole.id,
      verified_email: true,
      username: `user_${github_id.substring(0, 8)}`,
      faculty: '',
      university: '',
      academic_year: 1,
    });

    const { access_token, refresh_token } = await this.generateTokens(
      newUser.id,
    );

    return {
      user: newUser,
      access_token,
      refresh_token,
      needsProfileCompletion: true,
    };
  }

  async completeOAuthProfile(
    userId: string,
    completeProfileDto: CompleteOAuthProfileDto,
  ): Promise<User> {
    const user = await this.user_repository.findById(userId);

    if (!user) {
      throw new NotFoundException(ERROR_MESSAGES.USER_NOT_FOUND);
    }

    // Check if username is provided and is unique
    if (completeProfileDto.username) {
      const usernameExists = await this.user_repository.findByUsername(
        completeProfileDto.username,
      );
      if (usernameExists && usernameExists.id !== userId) {
        throw new BadRequestException(ERROR_MESSAGES.USERNAME_ALREADY_TAKEN);
      }
    }

    // Update user profile
    const updatedUser = await this.user_repository.update(userId, {
      faculty: completeProfileDto.faculty,
      university: completeProfileDto.university,
      academic_year: completeProfileDto.academic_year,
      phone: completeProfileDto.phone,
      ...(completeProfileDto.username && {
        username: completeProfileDto.username,
      }),
      ...(completeProfileDto.major && { major: completeProfileDto.major }),
    });

    return updatedUser;
  }
}
