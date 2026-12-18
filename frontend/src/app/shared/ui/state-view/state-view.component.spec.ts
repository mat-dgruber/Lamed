import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { PaginationComponent } from './pagination.component';
import { SkeletonComponent } from './skeleton.component';
import { StateViewComponent, ViewState } from './state-view.component';

@Component({
  standalone: true,
  imports: [StateViewComponent, SkeletonComponent, PaginationComponent],
  template: `
    <lmd-state-view
      [state]="state()"
      emptyTitle="Sem artigos"
      emptyActionLabel="Limpar filtros"
      errorTitle="Erro de rede"
      errorDetail="Não foi possível conectar ao servidor."
      [errorCode]="503"
      (emptyAction)="onEmptyAction()"
      (retry)="onRetry()"
    >
      <div id="loaded-content">Lista de Artigos</div>
    </lmd-state-view>

    <lmd-pagination
      [hasPrevious]="true"
      [hasNext]="true"
      pageInfo="Página 2"
      (previous)="onPrev()"
      (next)="onNext()"
    />
  `,
})
class HostComponent {
  readonly state = signal<ViewState>('loading');
  onEmptyAction = vi.fn();
  onRetry = vi.fn();
  onPrev = vi.fn();
  onNext = vi.fn();
}

describe('StateViewComponent, SkeletonComponent & PaginationComponent', () => {
  it('switches cleanly across loading, empty, error and success states and emits pagination events', async () => {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('lmd-skeleton')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#loaded-content')).toBeNull();

    fixture.componentInstance.state.set('empty');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Sem artigos');
    (fixture.nativeElement.querySelector('button') as HTMLButtonElement).click();
    expect(fixture.componentInstance.onEmptyAction).toHaveBeenCalledTimes(1);

    fixture.componentInstance.state.set('error');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Erro de rede');
    expect(fixture.nativeElement.textContent).toContain('503');
    const retryBtn = fixture.nativeElement.querySelector('[role="alert"] button') as HTMLButtonElement;
    retryBtn.click();
    expect(fixture.componentInstance.onRetry).toHaveBeenCalledTimes(1);

    fixture.componentInstance.state.set('success');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#loaded-content')).not.toBeNull();

    const prevBtn = fixture.nativeElement.querySelector(
      'nav[aria-label="Paginação"] button[data-dir="prev"]',
    ) as HTMLButtonElement;
    const nextBtn = fixture.nativeElement.querySelector(
      'nav[aria-label="Paginação"] button[data-dir="next"]',
    ) as HTMLButtonElement;
    prevBtn.click();
    nextBtn.click();
    expect(fixture.componentInstance.onPrev).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.onNext).toHaveBeenCalledTimes(1);
  });
});
