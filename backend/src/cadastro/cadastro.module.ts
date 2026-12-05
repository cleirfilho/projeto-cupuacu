import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  AdminDocumentosController,
  CadastroController,
  EmpresasController,
} from './cadastro.controller';
import {
  AceiteDocumento,
  ConviteEmpresa,
  DocumentoLegal,
  Empresa,
  UsuarioEmpresa,
} from './cadastro.entities';
import { CadastroService } from './cadastro.service';
import { CadastroTransacoes } from './cadastro.transacoes';
import { ConviteEmail } from './convite.email';
import { DocumentosService } from './documentos.service';
import { EmpresasService } from './empresas.service';

@Module({
  exports: [CadastroTransacoes, EmpresasService],
  imports: [
    TypeOrmModule.forFeature([
      Empresa,
      UsuarioEmpresa,
      ConviteEmpresa,
      DocumentoLegal,
      AceiteDocumento,
    ]),
  ],
  controllers: [
    CadastroController,
    EmpresasController,
    AdminDocumentosController,
  ],
  providers: [
    CadastroService,
    CadastroTransacoes,
    ConviteEmail,
    DocumentosService,
    EmpresasService,
  ],
})
export class CadastroModule {}
