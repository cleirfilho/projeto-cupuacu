import { HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HotToastService } from '@ngxpert/hot-toast';
import { finalize } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { BrandLogoComponent } from '../../core/brand/brand-logo.component';
import { ThemePickerComponent } from '../../core/theme/theme-picker.component';

const loginToastOptions = { position: 'top-center', duration: 7000 } as const;

@Component({
  selector: 'app-login',
  imports: [
    BrandLogoComponent,
    ThemePickerComponent,
    ReactiveFormsModule,
    RouterLink,
  ],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css',
})
export class LoginComponent {
  private readonly formBuilder = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(HotToastService);

  private readonly emailInput =
    viewChild<ElementRef<HTMLInputElement>>('emailInput');
  private readonly senhaInput =
    viewChild<ElementRef<HTMLInputElement>>('senhaInput');

  private readonly submitted = signal(false);
  protected readonly ready = signal(false);
  protected readonly loading = signal(false);
  protected readonly loginError = signal('');
  protected readonly loginForm = this.formBuilder.nonNullable.group({
    email: ['', Validators.required],
    senha: ['', [Validators.required, Validators.minLength(8)]],
  });

  constructor() {
    afterNextRender(() => this.ready.set(true));
  }

  protected onSubmit(emailDigitado: string, senha: string): void {
    if (!this.ready() || this.loading()) return;
    this.loginError.set('');
    this.submitted.set(true);
    // Alguns preenchimentos automáticos alteram o input sem emitir input.
    const email = emailDigitado.trim();
    this.loginForm.setValue({ email, senha });

    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      const campo = this.loginForm.controls.email.invalid
        ? this.emailInput()
        : this.senhaInput();
      campo?.nativeElement.focus();
      this.showValidationError();
      return;
    }

    this.loading.set(true);

    this.authService
      .login(email, senha)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: () => {
          const aviso = this.route.snapshot.queryParamMap.get('aviso');
          if (aviso && /^[a-f0-9]{48}$/.test(aviso))
            void this.router.navigate(['/admin/tarefas'], {
              queryParams: { aviso },
            });
          else void this.router.navigate(['/admin']);
        },
        error: (error: unknown) => {
          const message = this.getLoginError(error);
          this.loginError.set(message);
          this.toast.error(message, { ...loginToastOptions, ariaLive: 'off' });
        },
      });
  }

  protected isInvalid(controlName: 'email' | 'senha'): boolean {
    const control = this.loginForm.controls[controlName];
    return control.invalid && (control.touched || this.submitted());
  }

  private showValidationError(): void {
    const { email, senha } = this.loginForm.controls;

    if (email.invalid) {
      this.toast.error('Informe seu e-mail.', loginToastOptions);
      return;
    }

    if (senha.hasError('required')) {
      this.toast.error('Informe sua senha.', loginToastOptions);
      return;
    }

    if (senha.hasError('minlength')) {
      this.toast.error(
        'A senha deve ter pelo menos 8 caracteres.',
        loginToastOptions,
      );
      return;
    }
  }

  private getLoginError(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 401) return 'E-mail ou senha inválidos.';
      if (error.status === 400) return 'Confira o e-mail e a senha informados.';
    }

    return 'Não foi possível acessar o servidor. Tente novamente em instantes.';
  }
}
