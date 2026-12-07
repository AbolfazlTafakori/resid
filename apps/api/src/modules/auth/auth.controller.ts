import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  changePasswordSchema,
  ERROR_CODES,
  loginSchema,
  refreshTokenBodySchema,
  verifyTotpSchema,
} from '@resid/shared';
import type { Response } from 'express';
import {
  AllowPendingSecurity,
  ClientIp,
  CurrentAdmin,
} from '../../common/decorators/auth.decorators';
import { AppProblemException } from '../../common/errors/problem.exception';
import { AdminJwtGuard } from '../../common/guards/admin-jwt.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { AdminAuthContext, AuthenticatedRequest } from '../../common/types/auth.types';
import { ChangePasswordDto, LoginDto, RefreshTokenDto, VerifyTotpDto } from './auth.dto';
import { AuthService } from './auth.service';

@ApiTags('admin/auth')
@Controller('v1/admin/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Admin login with email, password, and optional TOTP' })
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginDto,
    @ClientIp() ip: string,
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const userAgent = req.header('user-agent') ?? '';
    const result = await this.authService.login(body, ip, userAgent);
    this.setAuthCookies(res, result.access_token, result.refresh_token, result.remember_me);
    return result;
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Refresh admin JWT session using httpOnly cookie or body token' })
  async refresh(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(refreshTokenBodySchema)) body: RefreshTokenDto,
    @ClientIp() ip: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = body.refresh_token ?? req.cookies['resid_refresh_token'];
    if (!token) {
      throw new AppProblemException({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.UNAUTHORIZED,
        title: 'Unauthorized',
        detail: 'Missing refresh token',
      });
    }
    const userAgent = req.header('user-agent') ?? '';
    const result = await this.authService.refresh(token, ip, userAgent);
    this.setAuthCookies(res, result.access_token, result.refresh_token, result.remember_me);
    return result;
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Clear admin httpOnly session cookies and revoke session' })
  async logout(
    @Req() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(refreshTokenBodySchema)) body: RefreshTokenDto,
    @ClientIp() ip: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = body.refresh_token ?? req.cookies['resid_refresh_token'];
    const userAgent = req.header('user-agent') ?? '';
    await this.authService.logout(token, ip, userAgent);
    res.clearCookie('resid_access_token', { path: '/' });
    res.clearCookie('resid_refresh_token', { path: '/' });
    return { ok: true };
  }

  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AdminJwtGuard)
  @AllowPendingSecurity()
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'Revoke all active admin sessions across every browser/token' })
  async logoutAll(
    @CurrentAdmin() admin: AdminAuthContext,
    @ClientIp() ip: string,
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const userAgent = req.header('user-agent') ?? '';
    await this.authService.logoutAll(admin.userId, ip, userAgent);
    res.clearCookie('resid_access_token', { path: '/' });
    res.clearCookie('resid_refresh_token', { path: '/' });
    return { ok: true };
  }

  @Get('me')
  @UseGuards(AdminJwtGuard)
  @AllowPendingSecurity()
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'Get authenticated admin profile and merchant memberships' })
  async me(@CurrentAdmin() admin: AdminAuthContext) {
    return this.authService.getMe(admin.userId);
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AdminJwtGuard)
  @AllowPendingSecurity()
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'Change admin password and clear must_change_password flag' })
  async changePassword(
    @CurrentAdmin() admin: AdminAuthContext,
    @Body(new ZodValidationPipe(changePasswordSchema)) body: ChangePasswordDto,
    @ClientIp() ip: string,
  ) {
    return this.authService.changePassword(admin.userId, body, ip);
  }

  @Post('totp/setup')
  @UseGuards(AdminJwtGuard)
  @AllowPendingSecurity()
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'Begin TOTP 2FA enrollment (returns secret + QR data URL)' })
  async setupTotp(@CurrentAdmin() admin: AdminAuthContext) {
    return this.authService.setupTotp(admin.userId);
  }

  @Post('totp/verify')
  @UseGuards(AdminJwtGuard)
  @AllowPendingSecurity()
  @ApiCookieAuth('resid_access_token')
  @ApiOperation({ summary: 'Verify 6-digit TOTP code and enable 2FA' })
  async verifyTotp(
    @CurrentAdmin() admin: AdminAuthContext,
    @Body(new ZodValidationPipe(verifyTotpSchema)) body: VerifyTotpDto,
    @ClientIp() ip: string,
  ) {
    return this.authService.verifyAndEnableTotp(admin.userId, body.code, ip);
  }

  private setAuthCookies(
    res: Response,
    accessToken: string,
    refreshToken: string,
    rememberMe = false,
  ): void {
    const isProd = process.env.NODE_ENV === 'production';
    res.cookie('resid_access_token', accessToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProd,
      path: '/',
      maxAge: 15 * 60 * 1000,
    });
    res.cookie('resid_refresh_token', refreshToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProd,
      path: '/',
      maxAge: (rememberMe ? 30 : 7) * 24 * 60 * 60 * 1000,
    });
  }
}
