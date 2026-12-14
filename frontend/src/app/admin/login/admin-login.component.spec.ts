import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SeoService } from '../../core/seo/seo.service';
import { AdminApiService, AdminSessionUser } from '../admin-api.service';
import { AdminAuthGateway } from './admin-auth.gateway';
import { AdminLoginComponent, NEUTRAL_AUTH_ERROR } from './admin-login.component';

describe('AdminLoginComponent', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function setup(options?: {
    redirectParam?: string;
    signInEmailFn?: (email: string, password: string) => Promise<string>;
    signInGoogleFn?: () => Promise<string>;
    createSessionResult?: AdminSessionUser | Error;
  }) {
    const authGatewayMock = {
      signInWithEmailPassword: vi
        .fn()
        .mockImplementation(options?.signInEmailFn ?? (async () => 'firebase-token-email')),
      signInWithGoogle: vi
        .fn()
        .mockImplementation(options?.signInGoogleFn ?? (async () => 'firebase-token-google')),
    };

    const adminApiMock = {
      createSession: vi.fn().mockImplementation(() => {
        if (options?.createSessionResult instanceof Error) {
          return throwError(() => options.createSessionResult);
        }
        return of(
          options?.createSessionResult ?? {
            uid: 'u1',
            email: 'editor@lamed148.com.br',
            role: 'editor',
            authenticated: true,
          },
        );
      }),
    };

    TestBed.configureTestingModule({
      imports: [AdminLoginComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParams: options?.redirectParam ? { redirect: options.redirectParam } : {},
            },
          },
        },
        { provide: AdminAuthGateway, useValue: authGatewayMock },
        { provide: AdminApiService, useValue: adminApiMock },
      ],
    });

    const fixture: ComponentFixture<AdminLoginComponent> =
      TestBed.createComponent(AdminLoginComponent);
    const router = TestBed.inject(Router);
    const seo = TestBed.inject(SeoService);
    fixture.detectChanges();

    return { fixture, authGatewayMock, adminApiMock, router, seo };
  }

  it('sets noindex, nofollow SEO tags and exposes password-manager friendly autocomplete', () => {
    const { fixture, seo } = setup();
    expect(seo.currentConfig()?.noindex).toBe(true);
    expect(seo.currentConfig()?.robots).toBe('noindex, nofollow');

    const host = fixture.nativeElement as HTMLElement;
    const emailInput = host.querySelector('input[type="email"]') as HTMLInputElement;
    const passInput = host.querySelector('#admin-password') as HTMLInputElement;

    expect(emailInput.getAttribute('autocomplete')).toBe('email');
    expect(passInput.getAttribute('autocomplete')).toBe('current-password');

    // WCAG 3.3.8: pasting password must NEVER be blocked
    const pasteEvent = new Event('paste', { bubbles: true, cancelable: true });
    passInput.dispatchEvent(pasteEvent);
    expect(pasteEvent.defaultPrevented).toBe(false);

    // No public self-registration
    expect(host.textContent).not.toContain('Criar conta');
    expect(host.textContent).not.toContain('Cadastre-se');
  });

  it('authenticates with email/password, exchanges token for __session and navigates to safe /admin redirect', async () => {
    const { fixture, authGatewayMock, adminApiMock, router } = setup({
      redirectParam: '/admin/bundles',
    });
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    fixture.componentInstance.email.set('editor@lamed148.com.br');
    fixture.componentInstance.password.set('super-secret-pass');
    fixture.detectChanges();

    await fixture.componentInstance.onSubmitEmail();
    fixture.detectChanges();

    expect(authGatewayMock.signInWithEmailPassword).toHaveBeenCalledWith(
      'editor@lamed148.com.br',
      'super-secret-pass',
    );
    expect(adminApiMock.createSession).toHaveBeenCalledWith('firebase-token-email');
    expect(navSpy).toHaveBeenCalledWith('/admin/bundles');
  });

  it('ignores external redirect URLs and falls back to /admin', async () => {
    const { fixture, router } = setup({ redirectParam: 'https://evil.example/steal' });
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    fixture.componentInstance.email.set('admin@lamed148.com.br');
    fixture.componentInstance.password.set('secret');
    await fixture.componentInstance.onSubmitEmail();

    expect(navSpy).toHaveBeenCalledWith('/admin');
  });

  it('shows identical neutral anti-enumeration error regardless of failure reason', async () => {
    const ctxNotFound = setup({
      signInEmailFn: async () => {
        throw new Error('EMAIL_NOT_FOUND');
      },
    });
    ctxNotFound.fixture.componentInstance.email.set('nobody@lamed148.com.br');
    ctxNotFound.fixture.componentInstance.password.set('123456');
    await ctxNotFound.fixture.componentInstance.onSubmitEmail();
    ctxNotFound.fixture.detectChanges();

    const msg1 = (ctxNotFound.fixture.nativeElement as HTMLElement).querySelector(
      '[role="alert"]',
    )?.textContent;
    expect(msg1).toContain(NEUTRAL_AUTH_ERROR);
    expect(msg1).not.toContain('EMAIL_NOT_FOUND');

    TestBed.resetTestingModule();

    const ctxForbidden = setup({
      createSessionResult: new Error('403 Forbidden'),
    });
    ctxForbidden.fixture.componentInstance.email.set('user@lamed148.com.br');
    ctxForbidden.fixture.componentInstance.password.set('valid-pass');
    await ctxForbidden.fixture.componentInstance.onSubmitEmail();
    ctxForbidden.fixture.detectChanges();

    const msg2 = (ctxForbidden.fixture.nativeElement as HTMLElement).querySelector(
      '[role="alert"]',
    )?.textContent;
    expect(msg2).toContain(NEUTRAL_AUTH_ERROR);
    expect(msg2).toBe(msg1);
  });

  it('authenticates via Google Sign-In button', async () => {
    const { fixture, authGatewayMock, adminApiMock, router } = setup();
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    await fixture.componentInstance.onGoogleSignIn();
    expect(authGatewayMock.signInWithGoogle).toHaveBeenCalledTimes(1);
    expect(adminApiMock.createSession).toHaveBeenCalledWith('firebase-token-google');
    expect(navSpy).toHaveBeenCalledWith('/admin');
  });

  it('rejects empty credentials with neutral error and toggles password visibility', async () => {
    const { fixture, authGatewayMock } = setup();
    const comp = fixture.componentInstance;

    await comp.onSubmitEmail();
    expect(authGatewayMock.signInWithEmailPassword).not.toHaveBeenCalled();
    expect(comp.errorMessage()).toBe(NEUTRAL_AUTH_ERROR);

    const toggleBtn = (fixture.nativeElement as HTMLElement).querySelector(
      'button[aria-pressed]',
    ) as HTMLButtonElement;
    expect(comp.showPassword()).toBe(false);
    toggleBtn.click();
    fixture.detectChanges();
    expect(comp.showPassword()).toBe(true);
  });

  it('shows an icon on the email submit button', () => {
    const { fixture } = setup();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('lmd-pill-button[type="submit"] lmd-icon')).not.toBeNull();
  });
});

