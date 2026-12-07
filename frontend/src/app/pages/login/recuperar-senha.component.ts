import { HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { BrandLogoComponent } from '../../core/brand/brand-logo.component';
import { ThemePickerComponent } from '../../core/theme/theme-picker.component';

@Component({
  selector: 'app-recuperar-senha',
  imports: [RouterLink, BrandLogoComponent, ThemePickerComponent],
  templateUrl: './recuperar-senha.component.html',
  styleUrl: './login.component.css',
})
export class RecuperarSenhaComponent {
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly rota = inject(ActivatedRoute);
  private token = '';

  protected readonly redefinir = this.rota.snapshot.data['redefinir'] === true;
  protected readonly pronto = signal(false);
  protected readonly enviando = signal(false);
  protected readonly concluido = signal(false);
  protected readonly linkInvalido = signal(false);
  protected readonly erroCampo = signal('');
  protected readonly erroEnvio = signal('');

  constructor() {
    afterNextRender(() => {
      this.token = this.rota.snapshot.fragment ?? '';
      this.linkInvalido.set(this.redefinir && !this.token);
      this.pronto.set(true);
    });
  }

  protected enviar(evento: SubmitEvent, campo: HTMLInputElement): void {
    evento.preventDefault();
    if (
      !this.pronto() ||
      this.enviando() ||
      this.concluido() ||
      this.linkInvalido()
    )
      return;

    this.erroEnvio.set('');
    const valor = this.redefinir ? campo.value : campo.value.trim();
    const erro = this.validar(campo, valor);
    this.erroCampo.set(erro);
    if (erro) {
      campo.focus();
      return;
    }

    this.enviando.set(true);
    const pedido = this.redefinir
      ? this.auth.redefinirSenha(this.token, valor)
      : this.auth.solicitarRecuperacao(valor);
    pedido
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.enviando.set(false)),
      )
      .subscribe({
        next: () => {
          this.token = '';
          this.concluido.set(true);
        },
        error: (error: unknown) => {
          if (error instanceof HttpErrorResponse && error.status === 400) {
            if (this.redefinir) {
              this.linkInvalido.set(true);
            } else {
              this.erroCampo.set('Informe um e-mail válido.');
              campo.focus();
            }
          } else {
            this.erroEnvio.set(
              'Não foi possível concluir o pedido. Tente novamente em instantes.',
            );
          }
        },
      });
  }

  private validar(campo: HTMLInputElement, valor: string): string {
    if (!this.redefinir)
      return !valor || campo.validity.typeMismatch
        ? 'Informe um e-mail válido.'
        : '';
    if ([...valor].length < 8)
      return 'Informe uma senha com pelo menos 8 caracteres.';
    if (new TextEncoder().encode(valor).length > 72)
      return 'Sua senha é muito longa. Use menos caracteres.';
    return '';
  }
}
