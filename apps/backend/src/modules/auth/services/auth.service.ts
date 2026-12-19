import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Prisma, User } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { createHash, randomUUID } from 'node:crypto';
import { AuthRepository } from '../repositories/auth.repository';
import { LoginDto, RegisterDto } from '../dto/auth.dto';

export const ACCESS_SECONDS = 15 * 60;
export const REFRESH_SECONDS = 7 * 24 * 60 * 60;
type Claims = { sub: string; sid: string; type: 'access' | 'refresh'; jti: string };

@Injectable()
export class AuthService {
  constructor(
    private readonly repository: AuthRepository,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  private publicUser(user: User) {
    return { id: user.id, name: user.name, email: user.email, role: user.role };
  }

  private hash(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }

  private secret(type: Claims['type']) {
    return this.config.getOrThrow<string>(type === 'access' ? 'JWT_ACCESS_SECRET' : 'JWT_REFRESH_SECRET');
  }

  private async tokens(user: User, sid: string) {
    const sign = (type: Claims['type'], expiresIn: number) =>
      this.jwt.signAsync({ sub: user.id, sid, type, jti: randomUUID() }, { secret: this.secret(type), expiresIn });
    const [access, refresh] = await Promise.all([sign('access', ACCESS_SECONDS), sign('refresh', REFRESH_SECONDS)]);
    return { access, refresh, user: this.publicUser(user) };
  }

  private async claims(token: string | undefined, type: Claims['type']): Promise<Claims> {
    if (!token) throw new UnauthorizedException();
    try {
      const claims = await this.jwt.verifyAsync<Claims>(token, { secret: this.secret(type), algorithms: ['HS256'] });
      if (claims.type !== type || !claims.sid || !claims.sub) throw new Error('Invalid claims');
      return claims;
    } catch {
      throw new UnauthorizedException();
    }
  }

  private async startSession(user: User) {
    const id = randomUUID();
    const tokens = await this.tokens(user, id);
    await this.repository.createSession(id, user.id, this.hash(tokens.refresh), new Date(Date.now() + REFRESH_SECONDS * 1000));
    return tokens;
  }

  async register(dto: RegisterDto) {
    if (Buffer.byteLength(dto.password) > 72) throw new BadRequestException('Password is too long');
    const passwordHash = await bcrypt.hash(dto.password, 12);
    try {
      const user = await this.repository.createUser(dto.name, dto.email, passwordHash);
      return this.startSession(user);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Email is already registered');
      }
      throw error;
    }
  }

  async login(dto: LoginDto) {
    const user = await this.repository.findUser(dto.email);
    if (!user || Buffer.byteLength(dto.password) > 72 || !await bcrypt.compare(dto.password, user.passwordHash)) {
      throw new UnauthorizedException('Invalid email or password');
    }
    return this.startSession(user);
  }

  async refresh(token: string | undefined) {
    const claims = await this.claims(token, 'refresh');
    const session = await this.repository.findSession(claims.sid);
    if (!session || session.userId !== claims.sub || session.expiresAt <= new Date()) throw new UnauthorizedException();
    const tokens = await this.tokens(session.user, session.id);
    const result = await this.repository.rotateSession(session.id, this.hash(token!), this.hash(tokens.refresh), new Date(Date.now() + REFRESH_SECONDS * 1000));
    if (result.count !== 1) throw new UnauthorizedException();
    return tokens;
  }

  async authenticate(token: string | undefined) {
    const claims = await this.claims(token, 'access');
    const session = await this.repository.findSession(claims.sid);
    if (!session || session.userId !== claims.sub || session.expiresAt <= new Date()) throw new UnauthorizedException();
    return this.publicUser(session.user);
  }

  async logout(token: string | undefined) {
    if (!token) return;
    const claims = await this.claims(token, 'refresh').catch(() => undefined);
    if (claims) await this.repository.revokeSession(claims.sid);
  }
}
