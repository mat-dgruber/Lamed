import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';
import { LAMED_SOCIAL_LINKS } from '../../core/constants/social-links';
import { TermosUsoComponent } from './termos-uso.component';

describe('TermosUsoComponent', () => {
  afterEach(() => {
    document.head
      .querySelectorAll('script[type="application/ld+json"], link[rel="canonical"]')
      .forEach((el) => el.remove());
  });

  it('renders usage terms, educational licensing, YouTube-only support notice, and SEO metadata', async () => {
    await TestBed.configureTestingModule({
      imports: [TermosUsoComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(TermosUsoComponent);
    const doc = TestBed.inject(DOCUMENT);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('Termos de Uso');
    expect(el.textContent).toContain('gratuito');
    expect(el.textContent).toContain('@Lamed148');
    expect(el.textContent).toContain(LAMED_SOCIAL_LINKS.email);
    expect(doc.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://lamed148.com.br/termos-de-uso',
    );
  });
});
