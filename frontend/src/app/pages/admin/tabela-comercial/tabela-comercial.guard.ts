import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { CadastroService } from '../../cadastro/cadastro.service';

export const tabelaComercialGuard: CanActivateFn = () => {
  const voltar = inject(Router).createUrlTree(['/admin/dashboard']);
  return inject(CadastroService)
    .conta()
    .pipe(
      map((conta) => (conta.role === 'ADMIN' ? true : voltar)),
      catchError(() => of(voltar)),
    );
};
