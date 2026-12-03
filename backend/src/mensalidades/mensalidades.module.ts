import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  MensalidadesController,
  TabelaComercialController,
} from './mensalidades.controller';
import { MensalidadesService } from './mensalidades.service';
import { TabelaComercial } from './tabela-comercial.entity';

@Module({
  imports: [TypeOrmModule.forFeature([TabelaComercial])],
  controllers: [MensalidadesController, TabelaComercialController],
  providers: [MensalidadesService],
})
export class MensalidadesModule {}
