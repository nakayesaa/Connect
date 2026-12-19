import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { AuthModule } from '../auth/auth.module';
import { CommitmentController } from './controllers/commitment.controller';
import { CommitmentRepository } from './repositories/commitment.repository';
import { CommitmentService } from './services/commitment.service';

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [CommitmentController],
  providers: [CommitmentRepository, CommitmentService],
})
export class CommitmentModule {}
