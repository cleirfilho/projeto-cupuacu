import { Module } from '@nestjs/common';
import { CadastroModule } from '../cadastro/cadastro.module';
import { TarefasController } from './tarefas.controller';
import { TarefasService } from './tarefas.service';
import { CentralService } from './central.service';
import { EntregasService } from './entregas.service';
@Module({
  imports: [CadastroModule],
  controllers: [TarefasController],
  providers: [TarefasService, CentralService, EntregasService],
})
export class TarefasModule {}
