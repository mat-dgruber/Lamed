import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  OnInit,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { environment } from '../../../environments/environment';
import { LAMED_SOCIAL_LINKS as LAMED_SOCIAL_OBJECT } from '../../core/constants/social-links';
import { LAMED_SOCIAL_LINKS } from '../../core/layout/lamed-navigation.constants';
import { SeoService } from '../../core/seo/seo.service';
import {
  AccordionComponent,
  type AccordionItem,
  PillButtonComponent,
  ToastService,
} from '../../shared/ui';

type SubmitState = 'idle' | 'submitting' | 'success' | 'error';

const SUBJECT_OPTIONS: readonly string[] = [
  'Dúvida sobre estudos',
  'Pedido de oração',
  'Sugestão de tema',
  'Parcerias/Institucional',
  'Problemas técnicos',
  'Outro',
];

const FAQ_ITEMS: AccordionItem[] = [
  {
    id: 'materiais-gratuitos',
    title: 'Os materiais em PDF e slides são gratuitos?',
    content:
      'Sim! Todos os PDFs, slides, infográficos, mapas mentais e artigos do Lamed são 100% gratuitos para uso pessoal e em sala de aula.',
  },
  {
    id: 'uso-igreja',
    title: 'Posso usar os vídeos e slides na minha igreja ou classe da Escola Sabatina?',
    content:
      'Com certeza. Os kits semanais foram criados exatamente para apoiar professores e líderes do Roteiro Teen e jovens em igrejas e grupos pequenos.',
  },
  {
    id: 'como-apoiar',
    title: 'Como posso apoiar financeiramente o projeto?',
    content:
      'Na versão atual, todo apoio financeiro ocorre exclusivamente pelo ecossistema do YouTube (Clube de Membros e botão Valeu), sem cobranças via PIX.',
  },
  {
    id: 'prazo-resposta',
    title: 'Qual é o prazo médio de resposta?',
    content:
      'Nossa equipe voluntária responde normalmente em até 48 horas úteis pelo e-mail informado no formulário.',
  },
];

const FIELD_METADATA: ReadonlyArray<{
  control: 'name' | 'email' | 'subject' | 'message';
  elementId: string;
  label: string;
}> = [
  { control: 'name', elementId: 'contato-nome', label: 'Nome' },
  { control: 'email', elementId: 'contato-email', label: 'E-mail' },
  { control: 'subject', elementId: 'contato-assunto', label: 'Assunto' },
  { control: 'message', elementId: 'contato-mensagem', label: 'Mensagem' },
];

@Component({
  selector: 'lmd-contato',
  standalone: true,
  imports: [ReactiveFormsModule, AccordionComponent, PillButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .lmd-field-shake {
      animation: lmd-shake 280ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    @keyframes lmd-shake {
      0%,
      100% {
        transform: translateX(0);
      }
      25% {
        transform: translateX(-5px);
      }
      75% {
        transform: translateX(5px);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .lmd-field-shake {
        animation: none;
      }
    }
  `,
  template: `
    <div class="space-y-10">
      <header class="space-y-3">
        <p class="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
          Atendimento &amp; Oração
        </p>
        <h1 class="font-extrabold tracking-tight text-[var(--text-primary)]">
          Fale com o Lamed
        </h1>
        <p class="reading-measure text-base text-[var(--text-body)]">
          Envie dúvidas sobre os estudos bíblicos, sugestões de temas ou pedidos de oração para a
          nossa equipe.
        </p>
      </header>

      <div class="grid gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.25fr)] lg:items-start">
        <!-- Coluna Lateral: Atendimento, Oração e FAQ -->
        <aside class="space-y-6">
          <section
            aria-labelledby="contato-atendimento-title"
            class="space-y-4 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-card)]"
          >
            <h2 id="contato-atendimento-title" class="text-lg font-extrabold text-[var(--text-primary)]">
              Atendimento Direto &amp; SLA
            </h2>
            <dl class="space-y-2.5 text-sm">
              <div>
                <dt class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  E-mail oficial
                </dt>
                <dd>
                  <a
                    [href]="'mailto:' + officialEmail"
                    class="font-bold text-[var(--brand-accent)] underline-offset-4 hover:underline"
                  >
                    {{ officialEmail }}
                  </a>
                </dd>
              </div>
              <div>
                <dt class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Prazo habitual
                </dt>
                <dd class="font-semibold text-[var(--text-primary)]">até 48 horas úteis</dd>
              </div>
            </dl>

            <div class="border-t border-[var(--border-subtle)] pt-3">
              <p class="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Canais Oficiais
              </p>
              <ul class="flex flex-wrap gap-2">
                @for (social of socialChannels; track social.id) {
                  <li>
                    <a
                      [href]="social.url"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="inline-flex min-h-[44px] items-center rounded-[var(--pill-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface-warm)] px-3.5 text-xs font-bold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-accent)]"
                    >
                      {{ social.label }} ({{ social.handle }})
                    </a>
                  </li>
                }
              </ul>
            </div>
          </section>

          <section
            aria-labelledby="contato-oracao-title"
            class="space-y-2 rounded-[var(--card-radius)] border border-[var(--brand-accent)]/35 bg-[var(--bg-surface-warm)] p-6 shadow-[var(--shadow-card)]"
          >
            <p class="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
              Acolhimento Espiritual
            </p>
            <h2 id="contato-oracao-title" class="text-lg font-extrabold text-[var(--text-primary)]">
              Pedidos de Oração
            </h2>
            <p class="text-sm leading-relaxed text-[var(--text-body)]">
              Mensagens enviadas com o assunto <strong>“Pedido de oração”</strong> são tratadas com
              sigilo absoluto e incluídas diariamente nas orações da equipe.
            </p>
          </section>

          <section aria-labelledby="contato-faq-title" class="space-y-3">
            <h2 id="contato-faq-title" class="text-lg font-extrabold text-[var(--text-primary)]">
              Perguntas Frequentes
            </h2>
            <lmd-accordion [items]="faqItems" />
          </section>
        </aside>

        <!-- Coluna Principal: Formulário Reativo -->
        <section
          aria-labelledby="contato-form-title"
          class="rounded-[var(--hero-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-elevated)] sm:p-8"
        >
          <h2 id="contato-form-title" class="text-xl font-extrabold text-[var(--text-primary)]">
            Envie sua mensagem
          </h2>
          <p class="mt-1 text-xs text-[var(--text-muted)]">
            Campos marcados com <span aria-hidden="true" class="font-bold text-[var(--status-danger)]">*</span> são obrigatórios.
          </p>

          @if (submitState() === 'success') {
            <div
              data-contato-success
              role="status"
              class="mt-6 space-y-3 rounded-2xl border border-[var(--status-success)] bg-[var(--bg-surface-warm)] p-5"
            >
              <p class="text-base font-extrabold text-[var(--text-primary)]">
                Mensagem enviada com sucesso!
              </p>
              <p class="text-sm leading-relaxed text-[var(--text-body)]">
                @if (lastSubmittedSubject() === 'Pedido de oração') {
                  Seu pedido de oração foi recebido com carinho e sigilo pela nossa equipe.
                  Estaremos orando por você e responderemos em até 48 horas úteis se desejar
                  conversar.
                } @else {
                  Obrigado por entrar em contato! Nossa equipe responderá no seu e-mail em até 48
                  horas úteis.
                }
              </p>
              <lmd-pill-button variant="ghost" size="sm" (clicked)="resetStatus()">
                Enviar outra mensagem
              </lmd-pill-button>
            </div>
          }

          @if (submitState() === 'error') {
            <div
              data-contato-error
              role="alert"
              class="mt-6 space-y-3 rounded-2xl border border-[var(--status-danger)] bg-[var(--bg-surface-warm)] p-5"
            >
              <p class="text-sm font-extrabold text-[var(--status-danger)]">
                Não foi possível enviar sua mensagem agora.
              </p>
              <p class="text-xs text-[var(--text-body)]">
                Verifique sua conexão e tente novamente, ou escreva diretamente para
                {{ officialEmail }}.
              </p>
              <lmd-pill-button variant="amber" size="sm" (clicked)="onSubmit()">
                Tentar novamente
              </lmd-pill-button>
            </div>
          }

          <form [formGroup]="contactForm" (ngSubmit)="onSubmit()" novalidate class="mt-6 space-y-5">
            <!-- Honeypot oculto anti-bot -->
            <div class="sr-only" aria-hidden="true">
              <label for="contato-honeypot">Não preencha este campo</label>
              <input
                id="contato-honeypot"
                type="text"
                name="_gotcha"
                formControlName="honeypot"
                autocomplete="off"
                tabindex="-1"
              />
            </div>

            <div>
              <label for="contato-nome" class="mb-1.5 block text-sm font-bold text-[var(--text-primary)]">
                Nome <span class="text-[var(--status-danger)]" aria-hidden="true">*</span>
              </label>
              <input
                id="contato-nome"
                type="text"
                formControlName="name"
                autocomplete="name"
                placeholder="Seu nome completo"
                [attr.aria-invalid]="hasError('name') ? 'true' : null"
                [attr.aria-describedby]="hasError('name') ? 'contato-nome-error' : null"
                [class.lmd-field-shake]="shakeCounter() > 0 && hasError('name')"
                [class.border-[var(--status-danger)]]="hasError('name')"
                class="min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 py-2.5 text-sm text-[var(--text-primary)]"
              />
              @if (hasError('name')) {
                <p id="contato-nome-error" class="mt-1.5 flex items-center gap-1.5 text-xs font-bold text-[var(--status-danger)]">
                  <span aria-hidden="true">⚠</span>
                  Informe seu nome com pelo menos 2 caracteres.
                </p>
              }
            </div>

            <div>
              <label for="contato-email" class="mb-1.5 block text-sm font-bold text-[var(--text-primary)]">
                E-mail <span class="text-[var(--status-danger)]" aria-hidden="true">*</span>
              </label>
              <input
                id="contato-email"
                type="email"
                formControlName="email"
                autocomplete="email"
                placeholder="voce@exemplo.com"
                [attr.aria-invalid]="hasError('email') ? 'true' : null"
                [attr.aria-describedby]="hasError('email') ? 'contato-email-error' : null"
                [class.lmd-field-shake]="shakeCounter() > 0 && hasError('email')"
                [class.border-[var(--status-danger)]]="hasError('email')"
                class="min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 py-2.5 text-sm text-[var(--text-primary)]"
              />
              @if (hasError('email')) {
                <p id="contato-email-error" class="mt-1.5 flex items-center gap-1.5 text-xs font-bold text-[var(--status-danger)]">
                  <span aria-hidden="true">⚠</span>
                  Informe um endereço de e-mail válido.
                </p>
              }
            </div>

            <div>
              <label for="contato-assunto" class="mb-1.5 block text-sm font-bold text-[var(--text-primary)]">
                Assunto <span class="text-[var(--status-danger)]" aria-hidden="true">*</span>
              </label>
              <select
                id="contato-assunto"
                formControlName="subject"
                [attr.aria-invalid]="hasError('subject') ? 'true' : null"
                [attr.aria-describedby]="hasError('subject') ? 'contato-assunto-error' : null"
                [class.lmd-field-shake]="shakeCounter() > 0 && hasError('subject')"
                [class.border-[var(--status-danger)]]="hasError('subject')"
                class="min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 py-2.5 text-sm text-[var(--text-primary)]"
              >
                <option value="">Selecione um assunto</option>
                @for (option of subjectOptions; track option) {
                  <option [value]="option">{{ option }}</option>
                }
              </select>
              @if (hasError('subject')) {
                <p id="contato-assunto-error" class="mt-1.5 flex items-center gap-1.5 text-xs font-bold text-[var(--status-danger)]">
                  <span aria-hidden="true">⚠</span>
                  Escolha o assunto da sua mensagem.
                </p>
              }
            </div>

            <div>
              <div class="mb-1.5 flex items-center justify-between gap-2">
                <label for="contato-mensagem" class="block text-sm font-bold text-[var(--text-primary)]">
                  Mensagem <span class="text-[var(--status-danger)]" aria-hidden="true">*</span>
                </label>
                <span class="tabular-nums text-xs text-[var(--text-muted)]">
                  {{ messageLength() }} / 2000
                </span>
              </div>
              <textarea
                id="contato-mensagem"
                rows="5"
                formControlName="message"
                placeholder="Escreva sua dúvida, sugestão ou pedido de oração..."
                [attr.aria-invalid]="hasError('message') ? 'true' : null"
                [attr.aria-describedby]="hasError('message') ? 'contato-mensagem-error' : null"
                [class.lmd-field-shake]="shakeCounter() > 0 && hasError('message')"
                [class.border-[var(--status-danger)]]="hasError('message')"
                class="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 py-3 text-sm text-[var(--text-primary)]"
              ></textarea>
              @if (hasError('message')) {
                <p id="contato-mensagem-error" class="mt-1.5 flex items-center gap-1.5 text-xs font-bold text-[var(--status-danger)]">
                  <span aria-hidden="true">⚠</span>
                  Escreva uma mensagem com pelo menos 10 caracteres.
                </p>
              }
            </div>

            <div class="flex flex-wrap items-center justify-between gap-4 pt-2">
              <p class="text-xs text-[var(--text-muted)]">
                Envio protegido contra spam. Seus dados não são vendidos nem compartilhados.
              </p>

              <lmd-pill-button
                type="submit"
                variant="amber"
                size="lg"
                [loading]="submitState() === 'submitting'"
              >
                Enviar Mensagem
              </lmd-pill-button>
            </div>
          </form>
        </section>
      </div>
    </div>
  `,
})
export class ContatoComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);
  private readonly seo = inject(SeoService);
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  readonly officialEmail = LAMED_SOCIAL_OBJECT.email;
  readonly socialChannels = LAMED_SOCIAL_LINKS;
  readonly subjectOptions = SUBJECT_OPTIONS;
  readonly faqItems = FAQ_ITEMS;

  readonly submitState = signal<SubmitState>('idle');
  readonly lastSubmittedSubject = signal<string>('');
  readonly shakeCounter = signal<number>(0);
  readonly messageLength = signal<number>(0);

  readonly contactForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, Validators.email]],
    subject: ['', [Validators.required]],
    message: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(2000)]],
    honeypot: [''],
  });

  ngOnInit(): void {
    this.configureSeo();
    this.contactForm.controls.message.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => {
        this.messageLength.set(value.length);
      });
  }

  hasError(controlName: 'name' | 'email' | 'subject' | 'message'): boolean {
    const control = this.contactForm.controls[controlName];
    return control.invalid && (control.touched || control.dirty);
  }

  resetStatus(): void {
    this.submitState.set('idle');
  }

  onSubmit(): void {
    if (this.submitState() === 'submitting') {
      return;
    }

    if (this.contactForm.controls.honeypot.value.trim().length > 0) {
      return;
    }

    if (this.contactForm.invalid) {
      this.contactForm.markAllAsTouched();
      this.shakeCounter.update((n) => n + 1);
      this.focusFirstInvalidField();
      return;
    }

    const { name, email, subject, message } = this.contactForm.getRawValue();
    this.submitState.set('submitting');

    this.http
      .post(
        environment.formspreeUrl,
        {
          name: name.trim(),
          email: email.trim(),
          subject,
          message: message.trim(),
        },
        { headers: { Accept: 'application/json' } },
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.lastSubmittedSubject.set(subject);
          this.submitState.set('success');
          this.contactForm.reset({
            name: '',
            email: '',
            subject: '',
            message: '',
            honeypot: '',
          });
          this.toast.success('Mensagem enviada! Responderemos em até 48 horas úteis.');
        },
        error: () => {
          this.submitState.set('error');
          this.toast.danger('Falha ao enviar a mensagem. Tente novamente em instantes.');
        },
      });
  }

  private focusFirstInvalidField(): void {
    const firstInvalid = FIELD_METADATA.find(
      (field) => this.contactForm.controls[field.control].invalid,
    );
    if (!firstInvalid) {
      return;
    }

    this.toast.danger(`Verifique o campo obrigatório: ${firstInvalid.label}.`);

    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const element = this.document.getElementById(firstInvalid.elementId);
    if (element instanceof HTMLElement) {
      if (typeof element.scrollIntoView === 'function') {
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      element.focus();
    }
  }

  private configureSeo(): void {
    this.seo.update({
      title: 'Contato & Pedidos de Oração — Lamed (@Lamed148)',
      description:
        'Entre em contato com a equipe Lamed, envie pedidos de oração em sigilo ou tire dúvidas sobre os estudos da Escola Sabatina.',
      path: '/contato',
      type: 'website',
      keywords: ['Contato Lamed', 'Pedido de oração Lamed148', 'Dúvidas Escola Sabatina'],
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'ContactPage',
          name: 'Contato — Lamed',
          url: `${LAMED_SOCIAL_OBJECT.site}/contato`,
          inLanguage: 'pt-BR',
        },
        {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: FAQ_ITEMS.map((item) => ({
            '@type': 'Question',
            name: item.title,
            acceptedAnswer: {
              '@type': 'Answer',
              text: item.content,
            },
          })),
        },
      ],
    });
  }
}
