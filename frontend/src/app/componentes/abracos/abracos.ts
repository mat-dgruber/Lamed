import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { SeoService } from '../../core/services/seo.service';
import {
  HugRequestPayload,
  TeenBasesService,
  TeenBaseSummary,
} from '../../services/teen-bases.service';
import { PodioComponent } from './podio/podio.component';
import { MapaBrasilComponent, UF_NAMES } from './mapa-brasil/mapa-brasil.component';

const NOT_BLANK = Validators.pattern(/\S/);

@Component({
  selector: 'app-abracos',
  standalone: true,
  imports: [ReactiveFormsModule, PodioComponent, MapaBrasilComponent],
  templateUrl: './abracos.html',
  styleUrl: './abracos.scss',
})
export class Abbracos {
  private readonly teenBases = inject(TeenBasesService);
  private readonly seo = inject(SeoService);
  private readonly router = inject(Router);

  readonly summary = signal<TeenBaseSummary | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly submitted = signal(false);
  readonly submitting = signal(false);
  readonly submitError = signal<string | null>(null);
  readonly selectedUf = signal<string | null>(null);
  readonly ufOptions = Object.entries(UF_NAMES).map(([uf, name]) => ({ uf, name }));
  readonly selectedUfName = computed(() => UF_NAMES[this.selectedUf() ?? ''] ?? '');
  readonly visibleBases = computed(() => {
    const data = this.summary();
    const uf = this.selectedUf();
    if (!uf) return data?.top_bases ?? [];
    return (data?.bases ?? data?.top_bases ?? []).filter((base) => base.uf === uf);
  });
  private readonly firstField = viewChild<ElementRef<HTMLInputElement>>('firstField');

  readonly form = new FormGroup({
    base_name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, NOT_BLANK, Validators.maxLength(120)],
    }),
    city: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, NOT_BLANK, Validators.maxLength(120)],
    }),
    uf: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    church: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(120)] }),
    message: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(500)] }),
    author_name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(120)],
    }),
    honeypot: new FormControl('', { nonNullable: true }),
  });

  constructor() {
    this.seo.updateTags({
      title: 'Abraços — Bases Teen',
      description:
        'Veja o mapa das bases Teen do Lamed e peça um abraço de oração para o seu grupo.',
      imageUrl: 'assets/Imagens/Fundo_Lamed-total.png',
      url: this.router.url,
    });
    this.loadData();
  }

  ufsCount(): number {
    return Object.keys(this.summary()?.uf_counts ?? {}).length;
  }

  toggleUf(uf: string): void {
    this.selectedUf.update((current) => (current === uf ? null : uf));
  }

  invalid(name: 'base_name' | 'city' | 'uf'): boolean {
    const control = this.form.controls[name];
    return control.invalid && control.touched;
  }

  scrollToForm(): void {
    const field = this.firstField()?.nativeElement;
    field?.scrollIntoView({ block: 'center' });
    field?.focus({ preventScroll: true });
  }

  loadData(): void {
    this.loading.set(true);
    this.error.set(null);
    this.teenBases.getSummary().subscribe({
      next: (summary) => {
        this.summary.set(summary);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Não foi possível carregar as bases Teen agora.');
        this.loading.set(false);
      },
    });
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.submitError.set('Revise os campos destacados.');
      return;
    }
    this.submitting.set(true);
    this.submitError.set(null);
    const payload: HugRequestPayload = this.form.getRawValue();
    this.teenBases.submitRequest(payload).subscribe({
      next: () => {
        this.submitted.set(true);
        this.submitting.set(false);
        this.form.reset();
      },
      error: (err: unknown) => {
        this.submitError.set(this.submitMessage(err));
        this.submitting.set(false);
      },
    });
  }

  private submitMessage(err: unknown): string {
    const status = err instanceof HttpErrorResponse ? err.status : -1;
    if (status === 429) {
      const seconds = Number(err instanceof HttpErrorResponse && err.headers.get('Retry-After'));
      const when = seconds > 0 ? `em cerca de ${Math.ceil(seconds / 60)} min` : 'mais tarde';
      return `Você enviou pedidos demais. Tente de novo ${when}.`;
    }
    if (status === 0) return 'Sem conexão com o servidor. Verifique sua internet e tente de novo.';
    if (status === 422) return 'Alguns dados são inválidos. Revise os campos e tente de novo.';
    return 'Não conseguimos enviar seu pedido. Tente novamente.';
  }
}
