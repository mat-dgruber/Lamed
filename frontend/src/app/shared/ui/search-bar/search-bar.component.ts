import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  model,
  OnInit,
  output,
  PLATFORM_ID,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

let searchIdSeq = 0;

@Component({
  selector: 'lmd-search-bar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form role="search" (submit)="onSubmit($event)" class="relative flex w-full items-center">
      <label [for]="inputId" class="sr-only">{{ label() }}</label>

      <span
        aria-hidden="true"
        class="pointer-events-none absolute left-4 flex items-center text-[var(--text-muted)]"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
          focusable="false"
        >
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
        </svg>
      </span>

      <input
        #searchInput
        [id]="inputId"
        type="search"
        inputmode="search"
        [value]="value()"
        [placeholder]="placeholder()"
        (input)="onInput($event)"
        class="min-h-[48px] w-full rounded-[var(--pill-radius)] border border-[var(--border-strong)] bg-[var(--bg-surface)] py-2.5 pl-11 pr-12 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
      />

      @if (value().length > 0) {
        <button
          type="button"
          aria-label="Limpar busca"
          (click)="clear()"
          class="absolute right-1 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-surface-warm)] hover:text-[var(--text-primary)]"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M18 6 6 18" />
            <path d="m6 6 12 12" />
          </svg>
        </button>
      }
    </form>
  `,
})
export class SearchBarComponent implements OnInit {
  readonly label = input<string>('Buscar conteúdo');
  readonly placeholder = input<string>('Buscar artigos, materiais ou temas...');
  readonly value = model<string>('');
  readonly debounceMs = input<number>(250);
  readonly syncQueryParam = input<string | null>(null);

  readonly searchChange = output<string>();
  readonly submitted = output<string>();

  readonly inputId = `lmd-search-${++searchIdSeq}`;

  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');
  private readonly router = inject(Router, { optional: true });
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.timer) {
        clearTimeout(this.timer);
      }
    });
  }

  ngOnInit(): void {
    const param = this.syncQueryParam();
    if (param && this.route) {
      const initial = this.route.snapshot.queryParams[param];
      if (typeof initial === 'string' && initial.length > 0) {
        this.value.set(initial);
      }
    }
  }

  onInput(event: Event): void {
    const nextValue = (event.target as HTMLInputElement).value;
    this.value.set(nextValue);

    if (this.timer) {
      clearTimeout(this.timer);
    }

    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    this.timer = setTimeout(() => {
      this.emitAndSync(nextValue);
    }, this.debounceMs());
  }

  onSubmit(event: Event): void {
    event.preventDefault();
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const current = this.value().trim();
    this.emitAndSync(current);
    this.submitted.emit(current);
  }

  clear(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.value.set('');
    this.emitAndSync('');
    this.searchInput()?.nativeElement.focus();
  }

  private emitAndSync(term: string): void {
    this.searchChange.emit(term);

    const param = this.syncQueryParam();
    if (param && this.router) {
      void this.router.navigate([], {
        queryParams: { [param]: term || null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }
  }
}
