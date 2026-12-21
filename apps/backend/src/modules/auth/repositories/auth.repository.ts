import { Prisma } from '../../../generated/prisma/client';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service';

@Injectable()
export class AuthRepository {
  // Injects Prisma to access authentication records in PostgreSQL.
  constructor(private readonly prisma: PrismaService) {}

  // Looks up a registered user by unique email address.
  findUser(email: string) {
    return this.prisma.user.findUnique({ where: { email } });
  }

  // Persists a new user with the hashed password.
  createUser(name: string, email: string, passwordHash: string) {
    return this.prisma.user.create({ data: { name, email, passwordHash } });
  }

  // Creates or replaces an OTP challenge only after the cooldown has passed.
  async issueChallenge(userId: string, id: string, codeHash: string, expiresAt: Date, cooldownBefore: Date) {
    const updated = await this.prisma.loginChallenge.updateMany({
      where: { userId, createdAt: { lte: cooldownBefore } },
      data: { id, codeHash, expiresAt, createdAt: new Date(), attempts: 0, consumedAt: null },
    });
    if (updated.count === 1) return true;
    try {
      await this.prisma.loginChallenge.create({ data: { userId, id, codeHash, expiresAt } });
      return true;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return false;
      throw error;
    }
  }

  // Loads an OTP challenge with the associated user.
  findChallenge(id: string) {
    return this.prisma.loginChallenge.findUnique({ where: { id }, include: { user: true } });
  }

  // Deletes the challenge when email delivery fails.
  removeChallenge(id: string) {
    return this.prisma.loginChallenge.deleteMany({ where: { id } });
  }

  // Increments the invalid OTP attempt count for an active challenge.
  recordFailedAttempt(id: string, maxAttempts: number) {
    return this.prisma.loginChallenge.updateMany({
      where: { id, attempts: { lt: maxAttempts }, consumedAt: null, expiresAt: { gt: new Date() } },
      data: { attempts: { increment: 1 } },
    });
  }

  // Consumes the OTP and inserts its session in one database transaction.
  consumeChallengeAndCreateSession(challengeId: string, codeHash: string, maxAttempts: number, session: { id: string; userId: string; refreshHash: string; expiresAt: Date }) {
    return this.prisma.$transaction(async (transaction) => {
      const consumed = await transaction.loginChallenge.updateMany({
        where: { id: challengeId, codeHash, userId: session.userId, attempts: { lt: maxAttempts }, consumedAt: null, expiresAt: { gt: new Date() } },
        data: { consumedAt: new Date() },
      });
      if (consumed.count !== 1) return false;
      await transaction.authSession.create({ data: session });
      return true;
    });
  }

  // Loads a persisted JWT session with its user.
  findSession(id: string) {
    return this.prisma.authSession.findUnique({ where: { id }, include: { user: true } });
  }

  // Replaces the stored refresh-token hash only if the previous token is still valid.
  rotateSession(id: string, refreshHash: string, nextHash: string, expiresAt: Date) {
    return this.prisma.authSession.updateMany({
      where: { id, refreshHash, expiresAt: { gt: new Date() } },
      data: { refreshHash: nextHash, expiresAt },
    });
  }

  // Deletes the session so its tokens can no longer authenticate.
  revokeSession(id: string) {
    return this.prisma.authSession.deleteMany({ where: { id } });
  }
}
