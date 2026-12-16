import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { SkeletonComponent, SkeletonVariant } from './skeleton.component';

export type ViewState = 'loading' | 'empty' | 'error' | 'success';

@Component({
  selector: 'lmd-state-view',
  standalone: true,
  imports: [SkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
  `,
  template: `
    @switch (state()) {
      @case ('loading') {
        <div role="status" aria-live="polite">
          <span class="sr-only">Carregando conteúdo...</span>
          <lmd-skeleton [variant]="skeletonVariant()" [count]="skeletonCount()" />
        </div>
      }
      @case ('empty') {
        <section
          class="rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center"
        >
          <h3 class="text-lg font-extrabold text-[var(--text-primary)]">{{ emptyTitle() }}</h3>
          @if (emptyDescription()) {
            <p class="mx-auto mt-2 max-w-md text-sm text-[var(--text-muted)]">
              {{ emptyDescription() }}
            </p>
          }
          @if (emptyActionLabel()) {
            <button
              type="button"
              (click)="emptyAction.emit()"
              class="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-[var(--pill-radius)] bg-[var(--brand-action)] px-6 text-sm font-bold text-[var(--text-on-action)] transition-colors hover:bg-[var(--brand-action-hover)] hover:text-[var(--text-on-sculpt)]"
            >
              {{ emptyActionLabel() }}
            </button>
          }
        </section>
      }
      @case ('error') {
        <section
          role="alert"
          class="rounded-[var(--card-radius)] border border-[var(--status-danger)] bg-[var(--bg-surface)] p-6"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-lg font-extrabold text-[var(--text-primary)]">{{ errorTitle() }}</h3>
            @if (errorCode() !== null) {
              <span class="tabular-nums rounded-full border border-[var(--border-strong)] px-2.5 py-0.5 text-xs font-bold">
                Código {{ errorCode() }}
              </span>
            }
          </div>
          @if (errorDetail()) {
            <p class="mt-2 text-sm text-[var(--text-body)]">{{ errorDetail() }}</p>
          }
          <button
            type="button"
            (click)="retry.emit()"
            class="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-[var(--pill-radius)] bg-[var(--brand-action)] px-5 text-sm font-bold text-[var(--text-on-action)] transition-colors hover:bg-[var(--brand-action-hover)] hover:text-[var(--text-on-sculpt)]"
          >
            {{ retryLabel() }}
          </button>
        </section>
      }
      @case ('success') {
        <ng-content />
      }
    }
  `,
})
export class StateViewComponent {
  readonly state = input.required<ViewState>();
  readonly skeletonVariant = input<SkeletonVariant>('card');
  readonly skeletonCount = input<number>(3);

  readonly emptyTitle = input<string>('Nenhum resultado encontrado');
  readonly emptyDescription = input<string>('');
  readonly emptyActionLabel = input<string | null>(null);

  readonly errorTitle = input<string>('Não foi possível carregar os dados');
  readonly errorDetail = input<string>('');
  readonly errorCode = input<number | string | null>(null);
  readonly retryLabel = input<string>('Tentar novamente');

  readonly emptyAction = output<void>();
  readonly retry = output<void>();
}
