import { ConfigService } from '@nestjs/config';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { storagePaths } from './storage-paths';

describe('storagePaths', () => {
  let directory: string;

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'cupuacu-storage-'));
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  function paths(variables: Record<string, string> = {}) {
    const config = new ConfigService();
    jest.spyOn(config, 'get').mockImplementation((key) => variables[key]);
    return storagePaths(config, directory);
  }

  async function existingFile(path: string) {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, '');
  }

  it('agrupa o SQLite e as mídias no storage padrão ou configurado', () => {
    expect(paths()).toEqual({
      database: join(directory, 'storage/database/cupuacu.sqlite'),
      blogMedia: join(directory, 'storage/media/blog'),
    });
    expect(paths({ STORAGE_PATH: join(directory, 'volume') })).toEqual({
      database: join(directory, 'volume/database/cupuacu.sqlite'),
      blogMedia: join(directory, 'volume/media/blog'),
    });
  });

  it('reaproveita o banco legado e a pasta de mídias correspondente', async () => {
    const database = join(directory, 'backend/database.sqlite');
    await existingFile(database);

    expect(paths()).toEqual({ database, blogMedia: database + '.blog-media' });
  });

  it('sinaliza bancos legados ambíguos e prioriza o banco do storage quando existe', async () => {
    await existingFile(join(directory, 'database.sqlite'));
    await existingFile(join(directory, 'backend/database.sqlite'));
    expect(() => paths()).toThrow('Defina DATABASE_PATH');

    const database = join(directory, 'storage/database/cupuacu.sqlite');
    await existingFile(database);
    expect(paths().database).toBe(database);
  });

  it('preserva caminhos explícitos e mídias legadas quando STORAGE_PATH é configurado', async () => {
    const database = join(directory, 'deploy.sqlite');
    const media = database + '.blog-media';
    await mkdir(media);

    const variables = { STORAGE_PATH: 'volume', DATABASE_PATH: database };
    expect(paths(variables)).toEqual({ database, blogMedia: media });
    expect(paths({ ...variables, BLOG_MEDIA_PATH: 'outra-pasta' })).toEqual({
      database,
      blogMedia: join(directory, 'outra-pasta'),
    });
    expect(paths({ DATABASE_PATH: ':memory:' }).database).toBe(':memory:');
  });
});
