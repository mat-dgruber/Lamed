import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { SkipLinkComponent } from './skip-link.component';

@Component({
  standalone: true,
  imports: [SkipLinkComponent],
  template: `
    <lmd-skip-link [targetId]="target" [label]="label" />
    <main id="main-content" tabindex="-1">Conteúdo</main>
  `,
})
class TestHostComponent {
  target = 'main-content';
  label = 'Pular para o conteúdo principal';
}

describe('SkipLinkComponent', () => {
  it('renders an anchor pointing to #main-content with accessible label', async () => {
    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();

    const link = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
    expect(link).not.toBeNull();
    expect(link.getAttribute('href')).toBe('#main-content');
    expect(link.textContent?.trim()).toBe('Pular para o conteúdo principal');
  });

  it('moves focus to target element on click', async () => {
    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();

    const link = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
    const main = fixture.nativeElement.querySelector('#main-content') as HTMLElement;

    link.click();
    expect(document.activeElement).toBe(main);
  });
});
