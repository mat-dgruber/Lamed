import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { SculptHeroComponent } from './sculpt-hero.component';

@Component({
  standalone: true,
  imports: [SculptHeroComponent],
  template: `
    <lmd-sculpt-hero title="Estudos Bíblicos Lamed" subtitle="Profundidade e clareza.">
      <span sculpt-badge>Lição da Semana</span>
      <div sculpt-actions><button type="button">Baixar Kit</button></div>
      <div sculpt-media><p>Bloco visual</p></div>
    </lmd-sculpt-hero>
  `,
})
class HostComponent {}

describe('SculptHeroComponent', () => {
  it('renders title, subtitle and projected sculpt slots', async () => {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();

    const h1 = fixture.nativeElement.querySelector('h1') as HTMLElement;
    expect(h1.textContent).toContain('Estudos Bíblicos Lamed');
    expect(fixture.nativeElement.textContent).toContain('Profundidade e clareza.');
    expect(fixture.nativeElement.textContent).toContain('Lição da Semana');
    expect(fixture.nativeElement.textContent).toContain('Baixar Kit');
    expect(fixture.nativeElement.textContent).toContain('Bloco visual');
  });
});
