import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  // Izinkan frontend Next.js (port 3000) mengakses API backend
  app.enableCors();

  // Ubah port ke 3001
  const port = process.env.PORT ?? 3001;
  await app.listen(port);
  console.log(`🚀 Backend MONEV SKI aktif di: http://localhost:${port}`);
}
void bootstrap().catch((error: unknown) => {
  console.error('Gagal menjalankan backend MONEV SKI.', error);
  process.exitCode = 1;
});