import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { HealthRepository } from '../src/modules/health/repositories/health.repository';

describe('Health endpoint', () => {
  let app: INestApplication;
  const checkDatabase = jest.fn<Promise<void>, []>();

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(HealthRepository)
      .useValue({ checkDatabase })
      .compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('reports that the API is running', async () => {
    await request(app.getHttpServer()).get('/api/health').expect(200, { status: 'ok' });
  });

  it('reports readiness when the database responds', async () => {
    checkDatabase.mockResolvedValueOnce(undefined);
    await request(app.getHttpServer()).get('/api/health/ready').expect(200, { status: 'ok' });
  });

  it('returns 503 when the database is unavailable', async () => {
    checkDatabase.mockRejectedValueOnce(new Error('Connection refused'));
    await request(app.getHttpServer()).get('/api/health/ready').expect(503);
  });
});
