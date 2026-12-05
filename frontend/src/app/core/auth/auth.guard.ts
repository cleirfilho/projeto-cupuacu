import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

export const authGuard: CanActivateFn = (_, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  return authService.isAuthenticated()
    ? true
    : router.createUrlTree(['/login'], {
        queryParams: /^\/admin\/tarefas\?aviso=[a-f0-9]{48}$/.test(state.url)
          ? { aviso: state.url.slice(-48) }
          : {},
      });
};
