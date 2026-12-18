import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';

const FMT = new Intl.NumberFormat('pt-BR');
const DURATION_MS = 900;

@Component({
  selector: 'lmd-count-up',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (value() === null) {
      <ng-content />
    } @else {
      <span aria-hidden="true" class="tabular-nums">{{ prefix() }}{{ display() }}{{ suffix() }}</span>
      <span class="sr-only">{{ prefix() }}{{ finalText() }}{{ suffix() }}</span>
    }
  `,
})
export class CountUpComponent {
  readonly value = input<number | null>(null);
  readonly prefix = input('');
  readonly suffix = input('');

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly shown = signal<number | null>(null);
  private hydrated = false;
  private visible = false;
  private frame = 0;

  readonly finalText = computed(() => FMT.format(this.value() ?? 0));
  readonly display = computed(() => FMT.format(Math.round(this.shown() ?? this.value() ?? 0)));

  constructor() {
    afterNextRender(() => {
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (reduce || typeof IntersectionObserver === 'undefined') {
        this.hydrated = true;
        return;
      }
      this.hydrated = true;
      const rect = this.el.nativeElement.getBoundingClientRect();
      // Visível na hidratação → valor presente fica estático (evita flash final→0→final);
      // valor tardio (null → número) anima via effect.
      if (rect.top < window.innerHeight && rect.bottom > 0) {
        this.visible = true;
        return;
      }
      if (this.value() !== null) {
        this.shown.set(0);
      }
      const io = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          this.visible = true;
          io.disconnect();
          this.animateTo(this.value());
        }
      });
      io.observe(this.el.nativeElement);
    });

    effect(() => {
      const target = this.value();
      untracked(() => {
        if (this.hydrated && this.visible) {
          this.animateTo(target);
        }
      });
    });
  }

  private animateTo(target: number | null): void {
    if (target === null) {
      return;
    }
    const from = this.shown() ?? 0;
    if (from === target) {
      this.shown.set(target);
      return;
    }
    cancelAnimationFrame(this.frame);
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min((now - start) / DURATION_MS, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      this.shown.set(from + (target - from) * eased);
      if (t < 1) {
        this.frame = requestAnimationFrame(step);
      }
    };
    this.frame = requestAnimationFrame(step);
  }
}
