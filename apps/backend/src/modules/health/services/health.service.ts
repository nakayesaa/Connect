import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { HealthRepository } from '../repositories/health.repository';

@Injectable()
export class HealthService {
  constructor(private readonly healthRepository: HealthRepository) {}

  getHealth() {
    return { status: 'ok' as const };
  }

  async getReadiness() {
    try {
      await this.healthRepository.checkDatabase();
    } catch {
      throw new ServiceUnavailableException('Database unavailable');
    }
    return this.getHealth();
  }
}
