import { HttpErrorResponse } from '@angular/common/http';
import { mensagemNfse } from './nfse.api';

describe('Mensagens de erro da NFS-e', () => {
  it('preserva a mensagem JSON recebida em um download de arquivo', async () => {
    const mensagem = 'O gerador local de DANFSe não devolveu um PDF válido.';
    const json = JSON.stringify({ message: mensagem });
    const error = new Blob([json], {
      type: 'application/json; charset=utf-8',
    });
    // O Blob do jsdom ainda não implementa a leitura com text().
    error.text = async () => json;

    expect(
      await mensagemNfse(new HttpErrorResponse({ error, status: 503 })),
    ).toBe(mensagem);
  });

  it('informa que a sessão expirou mesmo quando a resposta de download é binária', async () => {
    const error = new Blob(['{"message":"Unauthorized"}'], {
      type: 'application/json',
    });
    expect(
      await mensagemNfse(new HttpErrorResponse({ error, status: 401 })),
    ).toContain('Sua sessão expirou');
  });

  it('mostra o código HTTP quando a resposta do servidor não tem mensagem JSON', async () => {
    const error = new Blob(['<h1>Bad Gateway</h1>'], { type: 'text/html' });
    expect(
      await mensagemNfse(new HttpErrorResponse({ error, status: 502 })),
    ).toContain('HTTP 502');
  });
});
