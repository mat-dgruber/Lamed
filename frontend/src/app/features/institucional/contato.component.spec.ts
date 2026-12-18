import { DOCUMENT } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../environments/environment';
import { LAMED_SOCIAL_LINKS } from '../../core/constants/social-links';
import { ToastService } from '../../shared/ui';
import { ContatoComponent } from './contato.component';

describe('ContatoComponent', () => {
  afterEach(() => {
    document.head
      .querySelectorAll('script[type="application/ld+json"], link[rel="canonical"]')
      .forEach((el) => el.remove());
  });

  const setup = async () => {
    await TestBed.configureTestingModule({
      imports: [ContatoComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    const fixture = TestBed.createComponent(ContatoComponent);
    const httpMock = TestBed.inject(HttpTestingController);
    const toastService = TestBed.inject(ToastService);
    const doc = TestBed.inject(DOCUMENT);
    fixture.detectChanges();
    return { fixture, httpMock, toastService, doc, el: fixture.nativeElement as HTMLElement };
  };

  it('renders sidebar with official email, 48h SLA, @Lamed148 links, prayer card, and 4-item FAQ accordion', async () => {
    const { el, doc } = await setup();

    expect(el.textContent).toContain(LAMED_SOCIAL_LINKS.email);
    expect(el.textContent).toContain('48 horas úteis');
    expect(el.textContent).toContain('@Lamed148');
    expect(el.textContent).toContain('Pedidos de Oração');

    const faqTriggers = el.querySelectorAll('lmd-accordion button[aria-expanded]');
    expect(faqTriggers).toHaveLength(4);

    const jsonLd = JSON.parse(
      doc.head.querySelector('script[type="application/ld+json"]')?.textContent ?? '[]',
    ) as Array<Record<string, unknown>>;
    expect(jsonLd.map((item) => item['@type'])).toEqual(['ContactPage', 'FAQPage']);
  });

  it('applies guided recovery on invalid submit: aria-invalid, toast naming field, and focus on first error', async () => {
    const { fixture, toastService, el, httpMock } = await setup();
    const dangerSpy = vi.spyOn(toastService, 'danger');

    const nameInput = el.querySelector<HTMLInputElement>('#contato-nome')!;
    const focusSpy = vi.spyOn(nameInput, 'focus');
    nameInput.scrollIntoView = vi.fn();

    const form = el.querySelector('form')!;
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(nameInput.getAttribute('aria-invalid')).toBe('true');
    expect(dangerSpy).toHaveBeenCalledWith(expect.stringContaining('Nome'));
    expect(focusSpy).toHaveBeenCalled();

    httpMock.expectNone(environment.formspreeUrl);
  });

  it('blocks bot submission silently when hidden honeypot field is filled', async () => {
    const { fixture, el, httpMock } = await setup();
    const comp = fixture.componentInstance;

    comp.contactForm.setValue({
      name: 'Bot User',
      email: 'bot@example.com',
      subject: 'Outro',
      message: 'Mensagem automatizada suficientemente longa para passar na validação.',
      honeypot: 'http://spam.example.com',
    });
    fixture.detectChanges();

    const form = el.querySelector('form')!;
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    httpMock.expectNone(environment.formspreeUrl);
  });

  it('submits valid form to environment.formspreeUrl and handles success and retryable error', async () => {
    const { fixture, el, httpMock, toastService } = await setup();
    const successSpy = vi.spyOn(toastService, 'success');
    const comp = fixture.componentInstance;

    comp.contactForm.setValue({
      name: 'Ana Clara',
      email: 'ana@exemplo.com',
      subject: 'Pedido de oração',
      message: 'Por favor, orem pela nossa classe de adolescentes neste sábado.',
      honeypot: '',
    });
    fixture.detectChanges();

    const form = el.querySelector('form')!;
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(el.querySelector('button[type="submit"]')?.getAttribute('aria-busy')).toBe('true');

    const req = httpMock.expectOne(environment.formspreeUrl);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      name: 'Ana Clara',
      email: 'ana@exemplo.com',
      subject: 'Pedido de oração',
      message: 'Por favor, orem pela nossa classe de adolescentes neste sábado.',
    });
    req.flush({ ok: true });
    fixture.detectChanges();

    expect(successSpy).toHaveBeenCalled();
    expect(el.querySelector('[data-contato-success]')?.textContent).toContain('sigilo');
    expect(document.activeElement).toBe(el.querySelector('[data-contato-success]'));

    // Verify error handling
    comp.resetStatus();
    comp.contactForm.setValue({
      name: 'João Pedro',
      email: 'joao@exemplo.com',
      subject: 'Dúvida sobre estudos',
      message: 'Qual o versículo citado na aula desta semana sobre Daniel?',
      honeypot: '',
    });
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    const failReq = httpMock.expectOne(environment.formspreeUrl);
    failReq.flush({ error: 'Server error' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(el.querySelector('[data-contato-error]')?.textContent).toContain('Não foi possível enviar');
  });
});
