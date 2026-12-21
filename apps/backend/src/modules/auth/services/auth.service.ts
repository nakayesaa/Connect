import { BadRequestException, ConflictException, HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Prisma, User } from '../../../generated/prisma/client';
import * as bcrypt from 'bcrypt';
import { createHash, createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { AuthRepository } from '../repositories/auth.repository';
import { MailService } from '../../../infrastructure/mail/mail.service';
import { LoginDto, RegisterDto, VerifyCodeDto } from '../dto/auth.dto';

export const ACCESS_SECONDS = 15 * 60;
export const REFRESH_SECONDS = 7 * 24 * 60 * 60;
const CODE_SECONDS = 5 * 60;
const CODE_COOLDOWN_SECONDS = 60;
const MAX_CODE_ATTEMPTS = 5;
type Claims = { sub: string; sid: string; type: 'access' | 'refresh'; jti: string };

@Injectable()
export class AuthService {
  // Injects the database repository, JWT service, configuration, and email service.
  constructor(
    private readonly repository: AuthRepository,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly mail: MailService,
  ) {}

  // Returns user information that is safe to expose to the frontend.
  private publicUser(user: User) {
    return { id: user.id, name: user.name, email: user.email, role: user.role };
  }

  // Hashes a refresh token before persisting it in the session table.
  private hash(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }

  // Selects the signing secret for an access or refresh token.
  private secret(type: Claims['type']) {
    return this.config.getOrThrow<string>(type === 'access' ? 'JWT_ACCESS_SECRET' : 'JWT_REFRESH_SECRET');
  }

  // Creates a short-lived access token and a longer-lived refresh token.
  private async tokens(user: User, sid: string) {
    // Signs a JWT with its token type, session ID, and expiration.
    const sign = (type: Claims['type'], expiresIn: number) =>
      this.jwt.signAsync({ sub: user.id, sid, type, jti: randomUUID() }, { secret: this.secret(type), expiresIn });
    const [access, refresh] = await Promise.all([sign('access', ACCESS_SECONDS), sign('refresh', REFRESH_SECONDS)]);
    return { access, refresh, user: this.publicUser(user) };
  }

  // Verifies the JWT signature, token type, and required claims.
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

  // Protects the OTP using an HMAC tied to its challenge ID.
  private codeHash(id: string, code: string) {
    return createHmac('sha256', this.secret('refresh')).update(`${id}:${code}`).digest('hex');
  }

  // Generates and emails a six-digit OTP while enforcing resend cooldown.
  private async startChallenge(user: User) {
    const challengeId = randomUUID();
    const code = randomInt(0, 1000000).toString().padStart(6, '0');
    const expiresAt = new Date(Date.now() + CODE_SECONDS * 1000);
    const issued = await this.repository.issueChallenge(
      user.id, challengeId, this.codeHash(challengeId, code), expiresAt,
      new Date(Date.now() - CODE_COOLDOWN_SECONDS * 1000),
    );
    if (!issued) throw new HttpException('Please wait one minute before requesting another code.', HttpStatus.TOO_MANY_REQUESTS);
    try {
      await this.mail.sendLoginCode(user.email, code);
    } catch (error) {
      await this.repository.removeChallenge(challengeId);
      throw error;
    }
    return { challengeId, expiresIn: CODE_SECONDS };
  }

  // Checks the OTP and atomically consumes it while creating a session.
  async verifyCode(dto: VerifyCodeDto) {
    const challenge = await this.repository.findChallenge(dto.challengeId);
    if (!challenge || challenge.consumedAt || challenge.expiresAt <= new Date() || challenge.attempts >= MAX_CODE_ATTEMPTS) {
      throw new UnauthorizedException('Invalid or expired verification code. Request a new code.');
    }
    const hash = this.codeHash(challenge.id, dto.code);
    if (!timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(challenge.codeHash, 'hex'))) {
      await this.repository.recordFailedAttempt(challenge.id, MAX_CODE_ATTEMPTS);
      throw new UnauthorizedException('Invalid verification code.');
    }
    const id = randomUUID();
    const tokens = await this.tokens(challenge.user, id);
    const consumed = await this.repository.consumeChallengeAndCreateSession(challenge.id, hash, MAX_CODE_ATTEMPTS, {
      id, userId: challenge.userId, refreshHash: this.hash(tokens.refresh), expiresAt: new Date(Date.now() + REFRESH_SECONDS * 1000),
    });
    if (!consumed) throw new UnauthorizedException('Invalid or expired verification code. Request a new code.');
    return tokens;
  }

  // Hashes the password, creates a unique user, and starts OTP verification.
  async register(dto: RegisterDto) {
    if (Buffer.byteLength(dto.password) > 72) throw new BadRequestException('Password is too long');
    const passwordHash = await bcrypt.hash(dto.password, 12);
    try {
      const user = await this.repository.createUser(dto.name, dto.email, passwordHash);
      return this.startChallenge(user);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Email is already registered');
      }
      throw error;
    }
  }

  // Validates the email and bcrypt password hash before requesting an OTP.
  async login(dto: LoginDto) {
    const user = await this.repository.findUser(dto.email);
    if (!user || Buffer.byteLength(dto.password) > 72 || !await bcrypt.compare(dto.password, user.passwordHash)) {
      throw new UnauthorizedException('Invalid email or password');
    }
    return this.startChallenge(user);
  }

  // Validates the refresh token and rotates it to prevent token reuse.
  async refresh(token: string | undefined) {
    const claims = await this.claims(token, 'refresh');
    const session = await this.repository.findSession(claims.sid);
    if (!session || session.userId !== claims.sub || session.expiresAt <= new Date()) throw new UnauthorizedException();
    const tokens = await this.tokens(session.user, session.id);
    const result = await this.repository.rotateSession(session.id, this.hash(token!), this.hash(tokens.refresh), new Date(Date.now() + REFRESH_SECONDS * 1000));
    if (result.count !== 1) throw new UnauthorizedException();
    return tokens;
  }

  // Validates the access token and checks that its database session is active.
  async authenticate(token: string | undefined) {
    const claims = await this.claims(token, 'access');
    const session = await this.repository.findSession(claims.sid);
    if (!session || session.userId !== claims.sub || session.expiresAt <= new Date()) throw new UnauthorizedException();
    return this.publicUser(session.user);
  }

  // Revokes the persisted session associated with the refresh token.
  async logout(token: string | undefined) {
    if (!token) return;
    const claims = await this.claims(token, 'refresh').catch(() => undefined);
    if (claims) await this.repository.revokeSession(claims.sid);
  }
}
