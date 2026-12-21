import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '../../../generated/prisma/client';
import { AuthService } from '../services/auth.service';
import type { Request } from 'express';

export type AuthenticatedRequest = Request & { user: Awaited<ReturnType<AuthService['authenticate']>> };

// Extracts a named cookie from the incoming HTTP request.
export function readCookie(request: Request, name: string) {
  return request.headers.cookie?.split(';').map(cookie => cookie.trim()).find(cookie => cookie.startsWith(name + '='))?.slice(name.length + 1);
}

// Declares the roles allowed to access a protected route.
export const Roles = (...roles: Role[]) => SetMetadata('roles', roles);

@Injectable()
export class AuthGuard implements CanActivate {
  // Injects authentication and metadata services for route authorization.
  constructor(private readonly auth: AuthService, private readonly reflector: Reflector) { }

  // Authenticates the access cookie and enforces the route role requirements.
  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    request.user = await this.auth.authenticate(readCookie(request, 'connect_access'));
    const roles = this.reflector.getAllAndOverride<Role[]>('roles', [context.getHandler(), context.getClass()]);
    if (roles && !roles.includes(request.user.role)) throw new ForbiddenException();
    return true;
  }
}
