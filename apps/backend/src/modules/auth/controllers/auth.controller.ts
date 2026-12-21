import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { LoginDto, RegisterDto, VerifyCodeDto } from '../dto/auth.dto';
import { AuthGuard, readCookie, type AuthenticatedRequest } from '../guards/auth.guard';
import { ACCESS_SECONDS, AuthService, REFRESH_SECONDS } from '../services/auth.service';

@Controller('auth')
export class AuthController {
  // Injects the authentication service for the HTTP endpoints.
  constructor(private readonly auth: AuthService) {}

  // Defines secure HTTP-only cookie settings for the JWT session.
  private cookieOptions() {
    return { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict' as const, path: '/' };
  }

  // Stores access and refresh tokens as cookies and returns the user profile.
  private setSession(response: Response, session: Awaited<ReturnType<AuthService['verifyCode']>>) {
    const options = this.cookieOptions();
    response.cookie('connect_access', session.access, { ...options, maxAge: ACCESS_SECONDS * 1000 });
    response.cookie('connect_refresh', session.refresh, { ...options, maxAge: REFRESH_SECONDS * 1000 });
    return session.user;
  }

  // Accepts registration details and starts email verification.
  @Post('register')
  async register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }

  // Accepts login credentials and requests a verification code.
  @Post('login')
  @HttpCode(200)
  async login(@Body() dto: LoginDto) {
    return this.auth.login(dto);
  }

  // Verifies the OTP and creates the authenticated browser session.
  @Post('verify')
  @HttpCode(200)
  async verify(@Body() dto: VerifyCodeDto, @Res({ passthrough: true }) response: Response) {
    return this.setSession(response, await this.auth.verifyCode(dto));
  }

  // Renews the session using the refresh token from the browser cookie.
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    return this.setSession(response, await this.auth.refresh(readCookie(request, 'connect_refresh')));
  }

  // Revokes the session and clears both authentication cookies.
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    await this.auth.logout(readCookie(request, 'connect_refresh'));
    response.clearCookie('connect_access', this.cookieOptions());
    response.clearCookie('connect_refresh', this.cookieOptions());
  }

  // Returns the authenticated user attached by AuthGuard.
  @Get('me')
  @UseGuards(AuthGuard)
  me(@Req() request: AuthenticatedRequest) {
    return request.user;
  }
}
