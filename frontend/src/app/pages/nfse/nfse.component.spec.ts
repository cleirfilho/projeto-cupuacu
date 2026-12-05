import { TestBed } from '@angular/core/testing';
import { HotToastService } from '@ngxpert/hot-toast';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { CadastroService } from '../cadastro/cadastro.service';
import { NfseApi } from './nfse.api';
import { NfseComponent } from './nfse.component';

describe('Notas fiscais na área do cliente', () => {
  it('avisa sobre homologação e limita a navegação às operações do vínculo', async () => {
    const pedir = vi.fn(async (path: string) => {
      if (path === 'empresas')
        return [
          { id: 5, razaoSocial: 'Empresa de teste', cnpj: '12345678000195' },
        ];
      if (path === '5/configuracoes')
        return { ambiente: 'restrita', habilitada: true, podeEmitir: true };
      return [];
    });
    TestBed.configureTestingModule({
      providers: [
        { provide: NfseApi, useValue: { pedir } },
        {
          provide: HotToastService,
          useValue: { error: vi.fn(), success: vi.fn() },
        },
        {
          provide: CadastroService,
          useValue: { conta: () => of({ role: 'USUARIO' }) },
        },
      ],
    });
    const fixture = TestBed.createComponent(NfseComponent);
    const tela: HTMLElement = fixture.nativeElement;
    await vi.waitFor(() =>
      expect(tela.textContent).toContain('Ambiente de homologação'),
    );
    expect(tela.textContent).toContain('Emitir nota fiscal');
    expect(tela.textContent).not.toContain('Configurações fiscais');
    expect(tela.textContent).not.toContain('Simulador de NFS-e');
    expect(pedir).not.toHaveBeenCalledWith('0/dashboard');
  });
});
