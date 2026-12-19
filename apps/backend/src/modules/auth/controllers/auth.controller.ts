import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { LoginDto, RegisterDto, VerifyCodeDto } from '../dto/auth.dto';
import { AuthGuard, readCookie, type AuthenticatedRequest } from '../guards/auth.guard';
import { ACCESS_SECONDS, AuthService, REFRESH_SECONDS } from '../services/auth.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  private cookieOptions() {
    return { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict' as const, path: '/' };
  }

  private setSession(response: Response, session: Awaited<ReturnType<AuthService['verifyCode']>>) {
    const options = this.cookieOptions();
    response.cookie('connect_access', session.access, { ...options, maxAge: ACCESS_SECONDS * 1000 });
    response.cookie('connect_refresh', session.refresh, { ...options, maxAge: REFRESH_SECONDS * 1000 });
    return session.user;
  }

  @Post('register')
  async register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }

  @Post('login')
  @HttpCode(200)
  async login(@Body() dto: LoginDto) {
    return this.auth.login(dto);
  }

  @Post('verify')
  @HttpCode(200)
  async verify(@Body() dto: VerifyCodeDto, @Res({ passthrough: true }) response: Response) {
    return this.setSession(response, await this.auth.verifyCode(dto));
  }

  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    return this.setSession(response, await this.auth.refresh(readCookie(request, 'connect_refresh')));
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    await this.auth.logout(readCookie(request, 'connect_refresh'));
    response.clearCookie('connect_access', this.cookieOptions());
    response.clearCookie('connect_refresh', this.cookieOptions());
  }

  @Get('me')
  @UseGuards(AuthGuard)
  me(@Req() request: AuthenticatedRequest) {
    return request.user;
  }
}
