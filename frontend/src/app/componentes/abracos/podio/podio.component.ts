import { AfterViewChecked, Component, ElementRef, Input, OnChanges, OnDestroy, QueryList, ViewChildren } from '@angular/core';
import { TeenBase } from '../../../services/teen-bases.service';

@Component({
  selector: 'app-podio',
  standalone: true,
  imports: [],
  templateUrl: './podio.component.html',
  styleUrl: './podio.component.scss'
})
export class PodioComponent implements OnChanges, AfterViewChecked, OnDestroy {
  @Input() bases: TeenBase[] = [];

  @ViewChildren('fila') private filas?: QueryList<ElementRef<HTMLElement>>;

  private prevTops = new Map<string, { top: number; el: HTMLElement }>();
  private springs = new Map<string, { el: HTMLElement; x: number; v: number }>();
  private pendingFlip = false;
  private firstCheck = true;
  private rafId: number | null = null;

  get ranked(): TeenBase[] {
    return [...this.bases].sort((a, b) => b.hugs_count - a.hugs_count).slice(0, 10);
  }

  get totalHugs(): number {
    return this.ranked.reduce((acc, b) => acc + b.hugs_count, 0) || 1;
  }

  getPercentage(count: number): number {
    return Math.round((count / this.totalHugs) * 100);
  }

  barScale(count: number): number {
    const max = this.ranked[0]?.hugs_count ?? 0;
    return max > 0 ? count / max : 0;
  }

  ngOnChanges(): void {
    this.pendingFlip = true;
  }

  ngAfterViewChecked(): void {
    if (!this.filas) return;
    if (this.firstCheck) {
      this.firstCheck = false;
      this.pendingFlip = false;
      this.prevTops = this.measure();
      return;
    }
    if (!this.pendingFlip) return;
    this.pendingFlip = false;
    this.flip();
  }

  ngOnDestroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.springs.clear();
  }

  private measure(): Map<string, { top: number; el: HTMLElement }> {
    const m = new Map<string, { top: number; el: HTMLElement }>();
    this.filas!.forEach(({ nativeElement: el }) => {
      const key = el.dataset['key'];
      if (key) m.set(key, { top: el.getBoundingClientRect().top, el });
    });
    return m;
  }

  // FLIP + mola amortecida: reordenação animada com dt real (spec §6.1.3/§7.1)
  private flip(): void {
    this.finishSprings();
    const now = this.measure();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    now.forEach((cur, key) => {
      const prev = this.prevTops.get(key);
      if (!prev) return;
      const delta = prev.top - cur.top;
      if (reduced || Math.abs(delta) < 1) return;
      cur.el.style.transform = `translateY(${delta}px)`;
      this.springs.set(key, { el: cur.el, x: delta, v: 0 });
    });
    this.prevTops = now;
    if (this.springs.size === 0 || this.rafId !== null) return;
    let last = performance.now();
    // ponytail: mola amortecida simples k=170 c=22 (ζ≈0.84); tuning fino via spring física real se precisar
    const tick = (t: number) => {
      const dt = Math.min((t - last) / 1000, 0.05); // dt real, clamp p/ aba em background
      last = t;
      let active = false;
      this.springs.forEach((s, key) => {
        s.v += (-170 * s.x - 22 * s.v) * dt;
        s.x += s.v * dt;
        if (Math.abs(s.x) < 0.25 && Math.abs(s.v) < 0.25) {
          s.el.style.transform = '';
          this.springs.delete(key);
        } else {
          s.el.style.transform = `translateY(${s.x}px)`;
          active = true;
        }
      });
      this.rafId = active ? requestAnimationFrame(tick) : null;
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private finishSprings(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.springs.forEach(s => { s.el.style.transform = ''; });
    this.springs.clear();
  }
}
