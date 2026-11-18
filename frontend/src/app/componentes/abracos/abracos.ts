import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { SeoService } from '../../core/services/seo.service';
import {
  HugRequestPayload,
  TeenBasesService,
  TeenBaseSummary,
} from '../../services/teen-bases.service';
import { PodioComponent } from './podio/podio.component';
import { MapaBrasilComponent } from './mapa-brasil/mapa-brasil.component';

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

  readonly form = new FormGroup({
    base_name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(120)],
    }),
    city: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(120)],
    }),
    uf: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(2), Validators.maxLength(2)],
    }),
    church: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(120)] }),
    message: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(1000)] }),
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
      this.submitError.set('Revise os campos obrigatórios destacados.');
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
      error: () => {
        this.submitError.set('Não conseguimos enviar seu pedido. Tente novamente.');
        this.submitting.set(false);
      },
    });
  }
}
