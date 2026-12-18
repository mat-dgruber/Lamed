import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { NotchedCardComponent } from './notched-card.component';

@Component({
  standalone: true,
  imports: [NotchedCardComponent],
  template: `
    <lmd-notched-card
      title="Fé na Cova dos Leões — Título Bem Longo Para Testar Anti-Colisão"
      eyebrow="Daniel 6"
      actionLabel="Ler artigo"
      (actionClick)="onAction()"
    >
      <p>Resumo do estudo bíblico.</p>
      <span card-footer>5 min de leitura</span>
    </lmd-notched-card>
  `,
})
class HostComponent {
  onAction = vi.fn();
}

describe('NotchedCardComponent', () => {
  it('renders title with pr-14 anti-collision class, 48px circular notch action and projected content', async () => {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();

    const heading = fixture.nativeElement.querySelector('h3') as HTMLElement;
    expect(heading.className).toContain('pr-14');
    expect(heading.textContent).toContain('Fé na Cova dos Leões');

    const actionBtn = fixture.nativeElement.querySelector(
      'button[aria-label="Ler artigo"]',
    ) as HTMLButtonElement;
    expect(actionBtn).not.toBeNull();
    actionBtn.click();
    expect(fixture.componentInstance.onAction).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.textContent).toContain('Resumo do estudo bíblico.');
    expect(fixture.nativeElement.textContent).toContain('5 min de leitura');
  });

  it('renders anchor link when actionRouterLink is provided', async () => {
    await TestBed.configureTestingModule({
      imports: [NotchedCardComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(NotchedCardComponent);
    fixture.componentRef.setInput('title', 'Estudo');
    fixture.componentRef.setInput('actionLabel', 'Abrir estudo');
    fixture.componentRef.setInput('actionRouterLink', ['/article/1']);
    fixture.detectChanges();

    const link = fixture.nativeElement.querySelector('a[aria-label="Abrir estudo"]');
    expect(link).not.toBeNull();
  });
});
