import { Component } from '@angular/core';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SeoService } from '../../core/seo/seo.service';
import { AdminApiService, AdminSessionUser } from '../admin-api.service';
import { AdminShellComponent } from './admin-shell.component';

@Component({ standalone: true, template: '<p>Child Route</p>' })
class DummyChildComponent {}

describe('AdminShellComponent', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  function setup(user: AdminSessionUser) {
    const sessionSig = signal<AdminSessionUser | null>(user);
    const adminApiMock = {
      sessionUser: sessionSig.asReadonly(),
      isAdmin: () => sessionSig()?.role === 'admin',
      isAuthenticated: () => Boolean(sessionSig()?.authenticated),
      logout: vi.fn().mockImplementation(() => {
        sessionSig.set(null);
        return of(undefined);
      }),
    };

    TestBed.configureTestingModule({
      imports: [AdminShellComponent],
      providers: [
        provideRouter([
          { path: 'admin', component: DummyChildComponent },
          { path: 'admin/login', component: DummyChildComponent },
        ]),
        { provide: AdminApiService, useValue: adminApiMock },
      ],
    });

    const fixture: ComponentFixture<AdminShellComponent> =
      TestBed.createComponent(AdminShellComponent);
    const seo = TestBed.inject(SeoService);
    const router = TestBed.inject(Router);
    fixture.detectChanges();

    return { fixture, adminApiMock, seo, router };
  }

  it('enforces noindex, nofollow via SeoService on initialization', () => {
    const { seo } = setup({ uid: 'u1', role: 'admin', authenticated: true });

    expect(seo.currentConfig()?.noindex).toBe(true);
    expect(seo.currentConfig()?.robots).toBe('noindex, nofollow');
    const robotsMeta = document.querySelector('meta[name="robots"]')?.getAttribute('content');
    expect(robotsMeta).toBe('noindex, nofollow');
  });

  it('shows Armazenamento and Equipe & Auditoria links only for admin role', () => {
    const adminCtx = setup({ uid: 'u1', role: 'admin', authenticated: true });
    const adminText = (adminCtx.fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(adminText).toContain('Visão Geral');
    expect(adminText).toContain('Bundles');
    expect(adminText).toContain('Artigos');
    expect(adminText).toContain('Vídeos');
    expect(adminText).toContain('Abraços');
    expect(adminText).toContain('Armazenamento');
    expect(adminText).toContain('Equipe & Auditoria');

    TestBed.resetTestingModule();

    const editorCtx = setup({ uid: 'u2', role: 'editor', authenticated: true });
    const editorText = (editorCtx.fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(editorText).toContain('Visão Geral');
    expect(editorText).toContain('Bundles');
    expect(editorText).toContain('Artigos');
    expect(editorText).not.toContain('Armazenamento');
    expect(editorText).not.toContain('Equipe & Auditoria');
  });

  it('renders theme switcher and toggles collapsible sidebar & mobile drawer', () => {
    const { fixture } = setup({ uid: 'u1', role: 'admin', authenticated: true });
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('lmd-theme-switcher')).not.toBeNull();

    const collapseBtn = host.querySelector(
      'button[aria-label="Alternar largura da barra lateral"]',
    ) as HTMLButtonElement;
    expect(collapseBtn).not.toBeNull();
    expect(fixture.componentInstance.sidebarCollapsed()).toBe(false);
    collapseBtn.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.sidebarCollapsed()).toBe(true);

    const mobileBtn = host.querySelector(
      'button[aria-label="Abrir menu administrativo"]',
    ) as HTMLButtonElement;
    mobileBtn.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.mobileDrawerOpen()).toBe(true);
  });

  it('logs out via DELETE /api/admin/session and navigates to /admin/login', () => {
    const { fixture, adminApiMock, router } = setup({
      uid: 'u1',
      email: 'admin@lamed148.com.br',
      role: 'admin',
      authenticated: true,
    });
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const logoutBtn = (fixture.nativeElement as HTMLElement).querySelector(
      'button[aria-label="Encerrar sessão administrativa"]',
    ) as HTMLButtonElement;
    expect(logoutBtn).not.toBeNull();
    logoutBtn.click();

    expect(adminApiMock.logout).toHaveBeenCalledTimes(1);
    expect(navSpy).toHaveBeenCalledWith(['/admin/login']);
  });

  it('supports quick search navigation and closes mobile drawer on Escape', () => {
    const { fixture, router } = setup({ uid: 'u1', role: 'admin', authenticated: true });
    const navByUrlSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture.componentInstance.onQuickSearch('bundles');
    expect(navByUrlSpy).toHaveBeenCalledWith('/admin/bundles');

    fixture.componentInstance.onQuickSearch('salmos');
    expect(navSpy).toHaveBeenCalledWith(['/admin/articles'], { queryParams: { q: 'salmos' } });

    fixture.componentInstance.mobileDrawerOpen.set(true);
    fixture.componentInstance.onEscape();
    expect(fixture.componentInstance.mobileDrawerOpen()).toBe(false);
  });
});
