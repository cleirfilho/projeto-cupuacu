import { Module } from '@nestjs/common';
import { CadastroModule } from '../cadastro/cadastro.module';
import { NfseController } from './nfse.controller';
import { NfseService } from './nfse.service';

@Module({
  imports: [CadastroModule],
  controllers: [NfseController],
  providers: [NfseService],
})
export class NfseModule {}
