import type { ConfigService } from '@nestjs/config';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

function legacyDatabasePath(directory: string) {
  const paths = ['database.sqlite', 'backend/database.sqlite']
    .map((path) => resolve(directory, path))
    .filter((path) => existsSync(path));

  if (paths.length > 1) {
    throw new Error(
      'Há dois bancos SQLite legados. Defina DATABASE_PATH com o banco que deseja usar.',
    );
  }

  return paths[0];
}

export function storagePaths(config: ConfigService, directory = process.cwd()) {
  const configuredStorage = config.get<string>('STORAGE_PATH');
  const storage = resolve(directory, configuredStorage || 'storage');
  const standardDatabase = join(storage, 'database', 'cupuacu.sqlite');
  const database =
    config.get<string>('DATABASE_PATH') ||
    (!configuredStorage && !existsSync(standardDatabase)
      ? (legacyDatabasePath(directory) ?? standardDatabase)
      : standardDatabase);
  const legacyMedia = resolve(directory, database + '.blog-media');
  const useLegacyMedia =
    existsSync(legacyMedia) ||
    (!configuredStorage && resolve(directory, database) !== standardDatabase);
  const blogMedia = resolve(
    directory,
    config.get<string>('BLOG_MEDIA_PATH') ||
      (useLegacyMedia ? legacyMedia : join(storage, 'media', 'blog')),
  );

  return { database, blogMedia };
}
