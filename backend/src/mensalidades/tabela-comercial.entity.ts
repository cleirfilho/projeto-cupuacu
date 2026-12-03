import { Column, Entity, PrimaryColumn } from 'typeorm';
import type { TabelaComercialDto } from './mensalidades.dto';

@Entity({ name: 'tabela_comercial', synchronize: false })
export class TabelaComercial {
  @PrimaryColumn({ type: 'integer' })
  id: number;

  @Column({ type: 'simple-json' })
  valores: TabelaComercialDto;
}
