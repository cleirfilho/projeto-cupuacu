import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { AuthModule } from './auth/auth.module';
import { UpdateBlogHeading1796479200000 } from './blog/blog-heading.migration';
import { CreateBlog1770000000000 } from './blog/blog.migration';
import { BlogModule } from './blog/blog.module';
import { CreateCadastro1785801600000 } from './cadastro/cadastro.migration';
import { CadastroModule } from './cadastro/cadastro.module';
import { SenhaConvite1796486900000 } from './cadastro/senha-convite.migration';
import { ContactModule } from './contact/contact.module';
import { MensalidadesModule } from './mensalidades/mensalidades.module';
import { CreateTabelaComercial1796299200000 } from './mensalidades/tabela-comercial.migration';
import { UserModule } from './users/user.module';
import { TarefasModule } from './tarefas/tarefas.module';
import {
  ChamadoPessoal1796486600000,
  DestinatarioTarefa1796486500000,
} from './tarefas/destinatario.migration';
import { TarefasContabeis1796486400000 } from './tarefas/tarefas.migration';
import { CreateNfse1796486700000 } from './nfse/nfse.migration';
import { NfseModule } from './nfse/nfse.module';
import { InstagramModule } from './instagram/instagram.module';
import { CreateInstagram1796486800000 } from './instagram/instagram.migration';
import { storagePaths } from './common/storage-paths';
import { validateEnvironment } from './common/environment';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: async (configService: ConfigService) => {
        validateEnvironment(configService);
        const { database } = storagePaths(configService);
        if (database !== ':memory:') {
          await mkdir(dirname(database), { recursive: true, mode: 0o700 });
        }
        return {
          type: 'sqlite',
          database,
          autoLoadEntities: true,
          synchronize: configService.get('NODE_ENV') === 'development',
          busyTimeout: 5_000,
          migrations: [
            CreateBlog1770000000000,
            CreateCadastro1785801600000,
            CreateTabelaComercial1796299200000,
            UpdateBlogHeading1796479200000,
            TarefasContabeis1796486400000,
            DestinatarioTarefa1796486500000,
            ChamadoPessoal1796486600000,
            CreateNfse1796486700000,
            CreateInstagram1796486800000,
            SenhaConvite1796486900000,
          ],
          migrationsRun: true,
        };
      },
    }),
    UserModule,
    AuthModule,
    ContactModule,
    BlogModule,
    CadastroModule,
    MensalidadesModule,
    TarefasModule,
    NfseModule,
    InstagramModule,
  ],
})
export class AppModule {}
