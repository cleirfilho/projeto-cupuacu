import { ConfigService } from '@nestjs/config';
import { createApplication } from './application';

async function bootstrap() {
  const app = await createApplication();
  await app.listen(
    Number(app.get(ConfigService).get('PORT', '3000')),
    '0.0.0.0',
  );
}

void bootstrap();
