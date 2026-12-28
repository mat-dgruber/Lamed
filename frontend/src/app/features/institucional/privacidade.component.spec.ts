import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';
import { LAMED_SOCIAL_LINKS } from '../../core/constants/social-links';
import { PrivacidadeComponent } from './privacidade.component';

describe('PrivacidadeComponent', () => {
  afterEach(() => {
    document.head
      .querySelectorAll('script[type="application/ld+json"], link[rel="canonical"]')
      .forEach((el) => el.remove());
  });

  it('renders LGPD Art. 14 minor protection, Formspree disclosure, GA4 transparency, and SEO metadata', async () => {
    await TestBed.configureTestingModule({
      imports: [PrivacidadeComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(PrivacidadeComponent);
    const doc = TestBed.inject(DOCUMENT);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('Política de Privacidade');
    expect(el.textContent).toContain('LGPD');
    expect(el.textContent).toContain('Art. 14');
    expect(el.textContent).toContain('Formspree');
    expect(el.textContent).toContain('GA4');
    expect(el.textContent).toContain('Lamed Exploradores');
    expect(el.textContent).toContain('10');
    expect(el.textContent).toContain('12 anos');
    expect(el.textContent).toContain('/exploradores/*');
    expect(el.textContent).toContain('não há rastreamento de Google Analytics / GA4');
    expect(el.textContent).toContain(LAMED_SOCIAL_LINKS.email);
    expect(doc.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://lamed148.com.br/politica-de-privacidade',
    );
  });
});
