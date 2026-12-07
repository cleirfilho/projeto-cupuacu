import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { CadastroService } from '../cadastro/cadastro.service';

export const loginGuard: CanActivateFn = (route) => {
  if (!inject(AuthService).isAuthenticated()) return true;

  const router = inject(Router);
  const aviso = route.queryParamMap.get('aviso');
  return inject(CadastroService)
    .conta()
    .pipe(
      map(() =>
        aviso && /^[a-f0-9]{48}$/.test(aviso)
          ? router.createUrlTree(['/admin/tarefas'], { queryParams: { aviso } })
          : router.createUrlTree(['/admin']),
      ),
      catchError(() => of(true)),
    );
};
