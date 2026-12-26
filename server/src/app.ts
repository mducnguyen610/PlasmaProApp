import 'reflect-metadata';
import { Controller, Get, Module, ValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, NestFactory } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import compression from 'compression';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuditController } from './accounts/audit.js';
import { AccountsController } from './accounts/controller.js';
import { CareController } from './care/controller.js';
import { DevicesController } from './care/devices.js';
import { CareService } from './care/service.js';
import { DraftsController } from './drafts/controller.js';
import { DraftsService } from './drafts/service.js';
import { ResearchController } from './research/controller.js';
import { SyncController } from './sync/controller.js';
import { ClinicalController } from './clinical/controller.js';
import { AuthController } from './auth/controller.js';
import { AuthGuard, Public } from './auth/guard.js';
import { AuthService } from './auth/service.js';
import { config } from './config.js';
import { Db } from './db.js';
import { DatabaseErrorFilter } from './errors.js';
import { EvaluationsController } from './evaluations/controller.js';
import { ImagesController } from './images/controller.js';
import { ImagesService } from './images/service.js';
import { ViewLogger } from './views.js';
import { NotificationsController } from './notifications/controller.js';
import { NotificationsService } from './notifications/service.js';
import { WoundsController } from './wounds/controller.js';
import { PatientsController } from './patients/controller.js';
import { PatientsService } from './patients/service.js';

@Controller('health')
class HealthController {
  constructor(private readonly db: Db) {}

  @Public() @Get()
  async health() {
    await this.db.query('SELECT 1');
    return { ok: true };
  }
}

@Module({
  imports: [
    JwtModule.register({ secret: config.jwtSecret, signOptions: { expiresIn: config.accessTokenSeconds, algorithm: 'HS256' } }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: config.authPerMinute }]),
  ],
  controllers: [HealthController, AuthController, PatientsController, AccountsController, WoundsController, ImagesController, EvaluationsController, CareController, DevicesController, SyncController, AuditController, ResearchController, DraftsController, ClinicalController, NotificationsController],
  providers: [Db, CareService, AuthService, PatientsService, ImagesService, DraftsService, NotificationsService, { provide: APP_FILTER, useClass: DatabaseErrorFilter }, { provide: APP_GUARD, useClass: AuthGuard }, { provide: APP_INTERCEPTOR, useClass: ViewLogger }],
})
class AppModule {}

export async function createApp() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: ['error', 'warn'] });
  // Hồ sơ là JSON lặp nhiều tên trường, nén còn khoảng một phần mười. Ảnh đã nén sẵn nên bỏ qua.
  app.use(compression());
  // Nháp bộ ảnh mang thông số chụp và phiếu của 5 ảnh, vượt mức 100 KB mặc định.
  app.useBodyParser('json', { limit: '1mb' });
  // Sau proxy HTTPS, lấy địa chỉ thật của người gọi để giới hạn đăng nhập không gộp mọi người làm một.
  if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY));
  app.setGlobalPrefix('api/v1');
  // Bản web của ứng dụng chạy ở địa chỉ khác nên cần khai báo. Ứng dụng trên điện thoại không cần.
  if (config.corsOrigins.length) app.enableCors({ origin: config.corsOrigins });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  // Trang thử API chỉ mở khi phát triển.
  if (process.env.NODE_ENV !== 'production') {
    const document = new DocumentBuilder().setTitle('Plasma Pro API').addBearerAuth().build();
    SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, document));
  }
  app.enableShutdownHooks();
  return app;
}
