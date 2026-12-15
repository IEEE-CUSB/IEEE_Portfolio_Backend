import {
  Body,
  Controller,
  Patch,
  Post,
  Get,
  Req,
  Res,
  UseGuards,
  BadRequestException,
  UseInterceptors,
  UploadedFile,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import type { Request, Response } from 'express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiConsumes,
  ApiForbiddenResponse,
} from '@nestjs/swagger';
import {
  ApiBadRequestErrorResponse,
  ApiConflictErrorResponse,
  ApiForbiddenErrorResponse,
  ApiInternalServerError,
  ApiNotFoundErrorResponse,
  ApiUnauthorizedErrorResponse,
} from 'src/decorators/swagger-error-responses.decorator';
import {
  ERROR_MESSAGES,
  SUCCESS_MESSAGES,
} from 'src/constants/swagger-messages';
import {
  get_current_user_swagger,
  get_my_access_swagger,
  login_swagger,
  logout_swagger,
  register_swagger,
  send_email_otp_swagger,
  verify_email_otp_swagger,
  send_password_reset_otp_swagger,
  reset_password_swagger,
  change_password_swagger,
  refresh_token_swagger,
  // google_oauth_swagger,
  // google_oauth_callback_swagger,
  // github_oauth_swagger,
  // github_oauth_callback_swagger,
} from './auth.swagger';
import { LoginDTO, RegisterDTO, GenerateOtpDTO, VerifyOtpDTO } from './dto';
// import { CompleteOAuthProfileDto } from './dto/complete-oauth-profile.dto';
import { ResponseMessage } from 'src/decorators/response-message.decorator';
import { SkipPhoneNumberCheck } from 'src/decorators/skip-phone-number-check.decorator';
// import { GoogleGuard } from './guards/google.guard';
// import { GithubGuard } from './guards/github.guard';
// import { JwtGuard } from './guards/jwt.guard';
import { ResetPasswordDTO } from './dto/reset-password.dto';
import { ChangePasswordDTO } from './dto/change-password.dto';
import { AuthGuard } from '@nestjs/passport';
import { User } from 'src/users/entities/user.entity';
import { FileInterceptor } from '@nestjs/platform-express';
import { EmailOtpDTO } from './dto/email-otp.dto';
import { plainToInstance } from 'class-transformer';
import { UserResponseDto } from 'src/users/dto/user-response.dto';
import { AccessService } from 'src/access/access.service';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth_service: AuthService,
    private readonly access_service: AccessService,
  ) {}

  private httpOnlyRefreshToken(response: Response, refresh: string) {
    response.cookie('refresh_token', refresh, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
  }

  private redirectWithTokens(
    response: Response,
    access_token: string,
    refresh_token: string,
    needsProfileCompletion: boolean,
  ) {
    this.httpOnlyRefreshToken(response, refresh_token);

    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
    const redirectUrl = `${frontendUrl}/auth/callback?needs_profile_completion=${needsProfileCompletion}`;

    response.redirect(redirectUrl);
  }

  @Get('me')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @ApiOperation(get_current_user_swagger.operation)
  @ApiOkResponse(get_current_user_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.AUTH_ME)
  getCurrentUser(@Req() req: Request & { user: User }) {
    return plainToInstance(UserResponseDto, req.user, {
      excludeExtraneousValues: true,
    });
  }

  // Any logged-in user may read their own access, so no @RequirePermission here.
  // For UI only: every protected route still re-checks with can().
  @Get('me/access')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @ApiOperation(get_my_access_swagger.operation)
  @ApiOkResponse(get_my_access_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.AUTH_ME_ACCESS)
  async getMyAccess(@Req() req: Request & { user: User }) {
    return { units: await this.access_service.permissionsByUnit(req.user.id) };
  }

  @ApiOperation(login_swagger.operation)
  @ApiBody({ type: LoginDTO })
  @ApiOkResponse(login_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.WRONG_CREDENTIALS)
  @ApiForbiddenResponse(login_swagger.responses.emailNotVerified)
  @ApiBadRequestErrorResponse(ERROR_MESSAGES.TOO_MANY_OTP_REQUESTS)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.LOGGED_IN)
  @Post('login')
  async login(
    @Body() login_dto: LoginDTO,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { access_token, refresh_token, user } =
      await this.auth_service.login(login_dto);

    this.httpOnlyRefreshToken(response, refresh_token);

    return {
      access_token,
      user: plainToInstance(UserResponseDto, user, {
        excludeExtraneousValues: true,
      }),
    };
  }

  @ApiOperation(register_swagger.operation)
  @ApiBody({ type: RegisterDTO })
  @ApiOkResponse(register_swagger.responses.success)
  @ApiConflictErrorResponse(ERROR_MESSAGES.EMAIL_ALREADY_EXISTS)
  @ApiConflictErrorResponse(ERROR_MESSAGES.USERNAME_ALREADY_TAKEN)
  @ApiBadRequestErrorResponse(ERROR_MESSAGES.PASSWORD_CONFIRMATION_MISMATCH)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @ResponseMessage(SUCCESS_MESSAGES.USER_REGISTERED)
  @Post('register')
  @UseInterceptors(FileInterceptor('cv'))
  @ApiConsumes('multipart/form-data')
  async register(
    @Body() registerDto: RegisterDTO,
    @UploadedFile() cv?: Express.Multer.File,
  ) {
    const user = await this.auth_service.register(registerDto, cv);

    return plainToInstance(UserResponseDto, user, {
      excludeExtraneousValues: true,
    });
  }

  @ApiOperation(logout_swagger.operation)
  @ApiOkResponse(logout_swagger.responses.success)
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ResponseMessage(SUCCESS_MESSAGES.LOGGED_OUT)
  @SkipPhoneNumberCheck()
  @Post('logout')
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const refresh_token = request.cookies?.refresh_token;

    const result = await this.auth_service.logout(refresh_token);

    // Clear the refresh_token cookie
    response.clearCookie('refresh_token', {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
    });

    return result;
  }

  @ApiOperation(refresh_token_swagger.operation)
  @ApiOkResponse(refresh_token_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ResponseMessage(SUCCESS_MESSAGES.NEW_ACCESS_TOKEN)
  @Post('token/refresh')
  async refreshAccessToken(@Req() request: Request) {
    const refresh_token = request.cookies?.refresh_token;

    if (!refresh_token) {
      throw new BadRequestException(ERROR_MESSAGES.NO_REFRESH_TOKEN_PROVIDED);
    }

    const { access_token } =
      await this.auth_service.refreshAccessToken(refresh_token);

    return { access_token };
  }

  @ApiOperation({
    summary: 'Send email verification OTP',
    description:
      'Send a verification OTP to the given email. No authentication required. ' +
      'Only works for accounts that are not yet verified.',
  })
  @ApiBody({ type: GenerateOtpDTO })
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.USER_NOT_FOUND)
  @ApiBadRequestErrorResponse(ERROR_MESSAGES.ACCOUNT_ALREADY_VERIFIED)
  @ApiBadRequestErrorResponse(ERROR_MESSAGES.TOO_MANY_OTP_REQUESTS)
  @ResponseMessage(SUCCESS_MESSAGES.OTP_GENERATED)
  @Post('otp/email/send')
  async sendEmailOtp(@Body() dto: GenerateOtpDTO) {
    return this.auth_service.sendEmailOtp(dto.email);
  }

  @ApiOperation(verify_email_otp_swagger.operation)
  @ApiBody({ type: EmailOtpDTO })
  @ApiOkResponse(verify_email_otp_swagger.responses.success)
  @ApiBadRequestErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiBadRequestErrorResponse(ERROR_MESSAGES.TOO_MANY_OTP_ATTEMPTS)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.USER_NOT_FOUND)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @Patch('otp/email/verify')
  async verifyEmailOtp(@Body() email_otp_dto: EmailOtpDTO) {
    return this.auth_service.verifyEmailOtp(
      email_otp_dto.email,
      email_otp_dto.otp,
    );
  }

  @ApiOperation(send_email_otp_swagger.operation)
  @ApiBody({ type: GenerateOtpDTO })
  @ApiOkResponse(send_email_otp_swagger.responses.success)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.USER_NOT_FOUND)
  @ApiBadRequestErrorResponse(ERROR_MESSAGES.ACCOUNT_ALREADY_VERIFIED)
  @ApiBadRequestErrorResponse(ERROR_MESSAGES.TOO_MANY_OTP_REQUESTS)
  @ApiInternalServerError(ERROR_MESSAGES.INTERNAL_SERVER_ERROR)
  @Post('otp/password/send')
  async sendPasswordResetOtp(@Body() generate_otp_dto: GenerateOtpDTO) {
    const result = await this.auth_service.sendPasswordResetOtp(
      generate_otp_dto.email,
    );
    return result;
  }

  @ApiOperation({
    summary: 'Check password reset OTP validity',
    description:
      'Verifies the OTP without consuming it, allowing frontend to proceed to password input.',
  })
  @ApiBadRequestErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiBadRequestErrorResponse(ERROR_MESSAGES.TOO_MANY_OTP_ATTEMPTS)
  @Post('otp/password/check')
  async checkPasswordResetOtp(@Body() email_otp_dto: EmailOtpDTO) {
    return this.auth_service.checkPasswordResetOtp(
      email_otp_dto.email,
      email_otp_dto.otp,
    );
  }

  @ApiOperation(reset_password_swagger.operation)
  @ApiBody({ type: ResetPasswordDTO })
  @ApiOkResponse(reset_password_swagger.responses.success)
  @ApiBadRequestErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiBadRequestErrorResponse(ERROR_MESSAGES.TOO_MANY_OTP_ATTEMPTS)
  @ApiBadRequestErrorResponse(ERROR_MESSAGES.PASSWORD_CONFIRMATION_MISMATCH)
  @ApiBadRequestErrorResponse(ERROR_MESSAGES.NEW_PASSWORD_SAME_AS_OLD)
  @ResponseMessage(SUCCESS_MESSAGES.PASSWORD_RESET)
  @Patch('password/reset')
  async resetPassword(@Body() reset_password_dto: ResetPasswordDTO) {
    const email = String(reset_password_dto.email);
    const otp = String(reset_password_dto.otp);
    const password = String(reset_password_dto.password);
    const confirmPassword = String(reset_password_dto.confirmPassword);
    const result = await this.auth_service.resetPasswordWithOtp(
      email,
      otp,
      password,
      confirmPassword,
    );
    return result;
  }

  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @ApiOperation(change_password_swagger.operation)
  @ApiBody({ type: ChangePasswordDTO })
  @ApiOkResponse(change_password_swagger.responses.success)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.INVALID_OR_EXPIRED_TOKEN)
  @ApiBadRequestErrorResponse(ERROR_MESSAGES.PASSWORD_CONFIRMATION_MISMATCH)
  @ApiBadRequestErrorResponse(ERROR_MESSAGES.NEW_PASSWORD_SAME_AS_OLD)
  @ApiUnauthorizedErrorResponse(ERROR_MESSAGES.WRONG_PASSWORD)
  @ApiNotFoundErrorResponse(ERROR_MESSAGES.USER_NOT_FOUND)
  @ResponseMessage(SUCCESS_MESSAGES.PASSWORD_CHANGED)
  @SkipPhoneNumberCheck()
  @Patch('password/change')
  async changePassword(
    @Body() change_password_dto: ChangePasswordDTO,
    @Req() req: Request & { user: User },
  ) {
    const currentPassword = String(change_password_dto.currentPassword);
    const password = String(change_password_dto.password);
    const confirmPassword = String(change_password_dto.confirmPassword);
    return this.auth_service.changePassword(
      req.user.id,
      currentPassword,
      password,
      confirmPassword,
    );
  }

  // @ApiOperation(google_oauth_swagger.operation)
  // @UseGuards(GoogleGuard)
  // @Get('google')
  // async googleAuth() {
  //   // This route is handled by GoogleGuard which redirects to Google
  // }

  // @ApiOperation(google_oauth_callback_swagger.operation)
  // @UseGuards(GoogleGuard)
  // @SkipPhoneNumberCheck()
  // @Get('google/callback')
  // async googleAuthCallback(@Req() request: Request, @Res() response: Response) {
  //   const user = request.user as any;

  //   if (!user?.google_id || !user?.email) {
  //     throw new BadRequestException(
  //       ERROR_MESSAGES.EMAIL_NOT_PROVIDED_BY_OAUTH_GOOGLE,
  //     );
  //   }

  //   const { access_token, refresh_token, needsProfileCompletion } =
  //     await this.auth_service.validateGoogleOAuth({
  //       google_id: user.google_id,
  //       email: user.email,
  //       name: user.name,
  //       image_url: user.image_url,
  //     });

  //   this.redirectWithTokens(
  //     response,
  //     access_token,
  //     refresh_token,
  //     needsProfileCompletion,
  //   );
  // }

  // @ApiOperation(github_oauth_swagger.operation)
  // @UseGuards(GithubGuard)
  // @Get('github')
  // async githubAuth() {
  //   // This route is handled by GithubGuard which redirects to GitHub
  // }

  // @ApiOperation(github_oauth_callback_swagger.operation)
  // @UseGuards(GithubGuard)
  // @SkipPhoneNumberCheck()
  // @Get('github/callback')
  // async githubAuthCallback(@Req() request: Request, @Res() response: Response) {
  //   const user = request.user as any;

  //   if (!user?.github_id || !user?.email) {
  //     throw new BadRequestException(
  //       ERROR_MESSAGES.EMAIL_NOT_PROVIDED_BY_OAUTH_GITHUB,
  //     );
  //   }

  //   const { access_token, refresh_token, needsProfileCompletion } =
  //     await this.auth_service.validateGithubOAuth({
  //       github_id: user.github_id,
  //       email: user.email,
  //       name: user.name,
  //       image_url: user.image_url,
  //     });

  //   this.redirectWithTokens(
  //     response,
  //     access_token,
  //     refresh_token,
  //     needsProfileCompletion,
  //   );
  // }

  // @ApiOperation({
  //   summary: 'Complete OAuth user profile',
  //   description:
  //     'Complete missing profile information after Google OAuth login',
  // })
  // @ApiBearerAuth()
  // @UseGuards(JwtGuard)
  // @SkipPhoneNumberCheck()
  // @Post('oauth/complete-profile')
  // @ResponseMessage(SUCCESS_MESSAGES.PROFILE_UPDATED)
  // async completeOAuthProfile(
  //   @Req() request: Request,
  //   @Body() completeProfileDto: CompleteOAuthProfileDto,
  // ) {
  //   const userId = (request.user as any)?.id;

  //   if (!userId) {
  //     throw new BadRequestException('User not authenticated');
  //   }

  //   const user = await this.auth_service.completeOAuthProfile(
  //     userId,
  //     completeProfileDto,
  //   );

  //   return { user };
  // }
}
