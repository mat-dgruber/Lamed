import {
  ChangeDetectionStrategy,
  Component,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SeoService } from '../../core/seo/seo.service';
import { LmdIconComponent, PillButtonComponent, ToastService } from '../../shared/ui';
import { AdminApiService } from '../admin-api.service';
import { sanitizeAdminRedirect } from '../admin.guard';
import { AdminAuthGateway } from './admin-auth.gateway';

export const NEUTRAL_AUTH_ERROR =
  'Não foi possível autenticar. Verifique suas credenciais ou permissões de acesso.';

@Component({
  selector: 'lmd-admin-login',
  standalone: true,
  imports: [FormsModule, RouterLink, PillButtonComponent, LmdIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex min-h-[100dvh] items-center justify-center bg-[var(--bg-canvas)] px-4 py-10">
      <section
        aria-labelledby="admin-login-title"
        class="w-full max-w-md rounded-[var(--card-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-elevated)] sm:p-8"
      >
        <div class="mb-6 flex items-center justify-between gap-3">
          <div class="flex items-center gap-3">
            <span
              class="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--brand-action)] text-lg font-extrabold text-[var(--text-on-action)]"
              aria-hidden="true"
            >
              L
            </span>
            <div>
              <h1 id="admin-login-title" class="text-2xl font-extrabold text-[var(--text-primary)]">
                Painel Editorial
              </h1>
              <p class="text-xs font-semibold text-[var(--text-muted)]">
                Acesso restrito à equipe Lamed
              </p>
            </div>
          </div>

          <a
            routerLink="/"
            class="inline-flex min-h-[44px] items-center rounded-full px-3 text-xs font-bold text-[var(--text-muted)] hover:bg-[var(--bg-surface-warm)] hover:text-[var(--text-primary)]"
          >
            Voltar ao site
          </a>
        </div>

        @if (errorMessage()) {
          <div
            role="alert"
            aria-live="polite"
            class="mb-5 rounded-2xl border border-[var(--status-danger)] bg-[var(--bg-surface-warm)] p-3.5 text-sm font-semibold text-[var(--text-primary)]"
          >
            {{ errorMessage() }}
          </div>
        }

        <form (ngSubmit)="onSubmitEmail()" class="space-y-4" novalidate>
          <div>
            <label for="admin-email" class="mb-1.5 block text-sm font-bold text-[var(--text-primary)]">
              E-mail institucional
            </label>
            <input
              id="admin-email"
              name="email"
              type="email"
              autocomplete="email"
              inputmode="email"
              required
              [ngModel]="email()"
              (ngModelChange)="email.set($event)"
              placeholder="equipe@lamed148.com.br"
              class="min-h-[48px] w-full rounded-2xl border border-[var(--border-control)] bg-[var(--bg-canvas)] px-4 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
          </div>

          <div>
            <div class="mb-1.5 flex items-center justify-between gap-2">
              <label for="admin-password" class="block text-sm font-bold text-[var(--text-primary)]">
                Senha
              </label>
              <button
                type="button"
                [attr.aria-pressed]="showPassword()"
                (click)="showPassword.set(!showPassword())"
                class="inline-flex min-h-[36px] items-center rounded-full px-2.5 text-xs font-bold text-[var(--brand-accent)] hover:bg-[var(--bg-surface-warm)]"
              >
                {{ showPassword() ? 'Ocultar senha' : 'Mostrar senha' }}
              </button>
            </div>
            <input
              id="admin-password"
              name="password"
              [type]="showPassword() ? 'text' : 'password'"
              autocomplete="current-password"
              required
              [ngModel]="password()"
              (ngModelChange)="password.set($event)"
              placeholder="Cole ou digite sua senha"
              class="min-h-[48px] w-full rounded-2xl border border-[var(--border-control)] bg-[var(--bg-canvas)] px-4 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
            <p class="mt-1.5 text-xs text-[var(--text-muted)]">
              Compatível com gerenciadores de senha e colagem (Ctrl/Cmd + V).
            </p>
          </div>

          <lmd-pill-button
            type="submit"
            variant="amber"
            size="lg"
            [fullWidth]="true"
            [loading]="submitting()"
          >
            <lmd-icon name="user" [size]="16" />
            Entrar com E-mail
          </lmd-pill-button>
        </form>

        <div class="my-5 flex items-center gap-3">
          <div class="h-px flex-1 bg-[var(--border-subtle)]"></div>
          <span class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">ou</span>
          <div class="h-px flex-1 bg-[var(--border-subtle)]"></div>
        </div>

        <lmd-pill-button
          variant="ghost"
          size="md"
          [fullWidth]="true"
          [loading]="submitting()"
          (clicked)="onGoogleSignIn()"
        >
          Entrar com Google
        </lmd-pill-button>

        <p class="mt-5 text-center text-xs text-[var(--text-muted)]">
          Sessão protegida via cookie HttpOnly SameSite=Strict. Contas são habilitadas apenas pela
          coordenação.
        </p>
      </section>
    </div>
  `,
})
export class AdminLoginComponent implements OnInit {
  private readonly adminApi = inject(AdminApiService);
  private readonly authGateway = inject(AdminAuthGateway);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly seo = inject(SeoService);
  private readonly toast = inject(ToastService);

  readonly email = signal('');
  readonly password = signal('');
  readonly showPassword = signal(false);
  readonly submitting = signal(false);
  readonly errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    this.seo.update({
      title: 'Entrar no Painel | Lamed',
      description: 'Autenticação administrativa da equipe editorial Lamed.',
      path: '/admin/login',
      noindex: true,
      robots: 'noindex, nofollow',
      jsonLd: null,
    });
  }

  async onSubmitEmail(): Promise<void> {
    if (this.submitting()) {
      return;
    }

    const emailValue = this.email().trim();
    const passwordValue = this.password();
    if (!emailValue || !passwordValue) {
      this.errorMessage.set(NEUTRAL_AUTH_ERROR);
      return;
    }

    this.errorMessage.set(null);
    this.submitting.set(true);

    try {
      const idToken = await this.authGateway.signInWithEmailPassword(emailValue, passwordValue);
      await this.exchangeTokenAndRedirect(idToken);
    } catch {
      this.errorMessage.set(NEUTRAL_AUTH_ERROR);
    } finally {
      this.submitting.set(false);
    }
  }

  async onGoogleSignIn(): Promise<void> {
    if (this.submitting()) {
      return;
    }

    this.errorMessage.set(null);
    this.submitting.set(true);

    try {
      const idToken = await this.authGateway.signInWithGoogle();
      await this.exchangeTokenAndRedirect(idToken);
    } catch {
      this.errorMessage.set(NEUTRAL_AUTH_ERROR);
    } finally {
      this.submitting.set(false);
    }
  }

  private async exchangeTokenAndRedirect(idToken: string): Promise<void> {
    await firstValueFrom(this.adminApi.createSession(idToken));
    this.toast.success('Sessão iniciada com sucesso.');
    const rawRedirect = this.route.snapshot.queryParams['redirect'] as string | undefined;
    const safeTarget = sanitizeAdminRedirect(rawRedirect) ?? '/admin';
    await this.router.navigateByUrl(safeTarget);
  }
}
