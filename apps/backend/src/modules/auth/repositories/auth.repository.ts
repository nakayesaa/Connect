import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service';

@Injectable()
export class AuthRepository {
  constructor(private readonly prisma: PrismaService) {}

  findUser(email: string) {
    return this.prisma.user.findUnique({ where: { email } });
  }

  createUser(name: string, email: string, passwordHash: string) {
    return this.prisma.user.create({ data: { name, email, passwordHash } });
  }

  createSession(id: string, userId: string, refreshHash: string, expiresAt: Date) {
    return this.prisma.authSession.create({ data: { id, userId, refreshHash, expiresAt } });
  }

  findSession(id: string) {
    return this.prisma.authSession.findUnique({ where: { id }, include: { user: true } });
  }

  rotateSession(id: string, refreshHash: string, nextHash: string, expiresAt: Date) {
    return this.prisma.authSession.updateMany({
      where: { id, refreshHash, expiresAt: { gt: new Date() } },
      data: { refreshHash: nextHash, expiresAt },
    });
  }

  revokeSession(id: string) {
    return this.prisma.authSession.deleteMany({ where: { id } });
  }
}
