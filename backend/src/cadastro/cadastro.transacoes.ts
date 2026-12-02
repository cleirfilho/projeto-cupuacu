import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';

@Injectable()
export class CadastroTransacoes implements OnModuleInit, OnModuleDestroy {
  private writer: DataSource;
  private tail = Promise.resolve();

  constructor(private readonly dataSource: DataSource) {}

  async onModuleInit() {
    const options = this.dataSource.options;
    if (options.type !== 'sqlite' || options.database === ':memory:') {
      this.writer = this.dataSource;
      return;
    }
    // O driver SQLite compartilha a conexão entre query runners. Separe as
    // transações do cadastro das consultas e gravações dos demais módulos.
    this.writer = await new DataSource({
      ...options,
      entities: this.dataSource.entityMetadatas.map(({ target }) => target),
      synchronize: false,
      migrationsRun: false,
      busyTimeout: 5_000,
    }).initialize();
  }

  async onModuleDestroy() {
    await this.tail;
    if (this.writer !== this.dataSource) await this.writer.destroy();
  }

  run<T>(work: (manager: EntityManager) => Promise<T>): Promise<T> {
    const result = this.tail.then(() =>
      this.writer.transaction(async (manager) => {
        // Obtenha a reserva de escrita antes de ler as versões e os vínculos.
        await manager.query(
          'UPDATE documentos_legais SET publicado = publicado WHERE 0',
        );
        return work(manager);
      }),
    );
    this.tail = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }
}
