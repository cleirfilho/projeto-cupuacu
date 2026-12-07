import {
  Component,
  inject,
  ChangeDetectionStrategy,
  DestroyRef,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of, startWith, switchMap } from 'rxjs';
import { NgbCollapse } from '@ng-bootstrap/ng-bootstrap';
import {
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { CadastroService } from '../../pages/cadastro/cadastro.service';
import { AdminBlogService } from '../../pages/admin/blog/admin-blog.service';
import { AuthService } from '../../core/auth/auth.service';
import { BrandLogoComponent } from '../../core/brand/brand-logo.component';
import { ThemeService } from '../../core/theme/theme.service';

@Component({
  selector: 'app-admin-layout',
  imports: [
    BrandLogoComponent,
    NgbCollapse,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
  ],
  templateUrl: './admin-layout.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './admin-layout.component.css',
})
export class AdminLayoutComponent {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly blog = inject(AdminBlogService);

  private readonly cadastro = inject(CadastroService);
  protected readonly conta = toSignal(
    this.cadastro.conta().pipe(catchError(() => of(null))),
  );
  protected readonly documentosPendentes = toSignal(
    this.cadastro.mudancaDocumentos$.pipe(
      startWith(undefined),
      switchMap(() =>
        this.cadastro.documentosDaConta().pipe(
          map(
            ({ documentos, pendentes }) =>
              documentos.every((doc) => doc.publicado) && pendentes.length > 0,
          ),
          catchError(() => of(false)),
        ),
      ),
    ),
  );

  protected menuCollapsed = true;

  constructor() {
    inject(ThemeService).useLightTheme(inject(DestroyRef));
  }

  protected toggleMenu(): void {
    this.menuCollapsed = !this.menuCollapsed;
  }

  protected closeMenu(): void {
    this.menuCollapsed = true;
  }

  protected logout(): void {
    if (this.conta()?.role === 'ADMIN') {
      this.blog.closeMediaSession().subscribe({ error: () => undefined });
    }
    this.authService.logout();
    void this.router.navigate(['/login']);
  }
}
