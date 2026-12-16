import { Component } from '@angular/core';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SeoService } from '../../core/seo/seo.service';
import { AdminApiService, AdminSessionUser } from '../admin-api.service';
import { By } from '@angular/platform-browser';
import { AdminCommandPaletteComponent } from './admin-command-palette.component';
import { AdminShellComponent } from './admin-shell.component';

@Component({ standalone: true, template: '<p>Child Route</p>' })
class DummyChildComponent {}

describe('AdminShellComponent', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const OVERVIEW = { total_bundles: 12, total_articles: 143 };

  function setup(
    user: AdminSessionUser,
    overview: () => Observable<unknown> = () => of(OVERVIEW),
  ) {
    const sessionSig = signal<AdminSessionUser | null>(user);
    const adminApiMock = {
      sessionUser: sessionSig.asReadonly(),
      isAdmin: () => sessionSig()?.role === 'admin',
      isAuthenticated: () => Boolean(sessionSig()?.authenticated),
      logout: vi.fn().mockImplementation(() => {
        sessionSig.set(null);
        return of(undefined);
      }),
      getAnalyticsOverview: vi.fn().mockImplementation(overview),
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
    expect(adminText).toContain('Materiais da Semana');
    expect(adminText).toContain('Artigos');
    expect(adminText).toContain('Vídeos');
    expect(adminText).toContain('Abraços');
    expect(adminText).toContain('Arquivos & Cache');
    expect(adminText).toContain('Equipe & Histórico');

    TestBed.resetTestingModule();

    const editorCtx = setup({ uid: 'u2', role: 'editor', authenticated: true });
    const editorText = (editorCtx.fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(editorText).toContain('Visão Geral');
    expect(editorText).toContain('Materiais da Semana');
    expect(editorText).toContain('Artigos');
    expect(editorText).not.toContain('Arquivos & Cache');
    expect(editorText).not.toContain('Equipe & Histórico');
  });

  it('renders theme switcher, starts sidebar collapsed and expands on hover or pin toggle', () => {
    const { fixture } = setup({ uid: 'u1', role: 'admin', authenticated: true });
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('lmd-theme-switcher')).not.toBeNull();
    expect(fixture.componentInstance.sidebarCollapsed()).toBe(true);
    expect(fixture.componentInstance.sidebarExpanded()).toBe(false);

    const aside = host.querySelector('aside[aria-label="Menu administrativo"]') as HTMLElement;
    aside.dispatchEvent(new MouseEvent('mouseenter'));
    fixture.detectChanges();
    expect(fixture.componentInstance.sidebarExpanded()).toBe(true);

    const pinBtn = host.querySelector(
      'button[aria-label="Fixar barra lateral aberta"]',
    ) as HTMLButtonElement;
    expect(pinBtn).not.toBeNull();
    pinBtn.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.sidebarCollapsed()).toBe(false);

    const collapseBtn = host.querySelector(
      'button[aria-label="Recolher barra lateral"]',
    ) as HTMLButtonElement;
    expect(collapseBtn).not.toBeNull();
    collapseBtn.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.sidebarCollapsed()).toBe(true);

    aside.dispatchEvent(new MouseEvent('mouseleave'));
    fixture.detectChanges();
    expect(fixture.componentInstance.sidebarExpanded()).toBe(false);

    aside.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.sidebarExpanded()).toBe(true);

    aside.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: document.body }));
    fixture.detectChanges();
    expect(fixture.componentInstance.sidebarExpanded()).toBe(false);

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

  it('shows an icon for every nav item of the admin', () => {
    const { fixture } = setup({ uid: 'u1', role: 'admin', authenticated: true });
    const nav = (fixture.nativeElement as HTMLElement).querySelector('nav[aria-label="Seções do painel"]')!;

    expect(nav.querySelectorAll('lmd-icon').length).toBe(7);
  });

  it('shows bundles and articles counts from the overview', () => {
    const { fixture } = setup({ uid: 'u1', role: 'admin', authenticated: true });
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('143');
    expect(text).toContain('12');
  });

  it('hides counts when the overview call fails', () => {
    const { fixture } = setup(
      { uid: 'u1', role: 'admin', authenticated: true },
      () => throwError(() => new Error('timeout')),
    );
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).not.toContain('143');
    expect(text).toContain('Artigos');
  });

  it('shows the current section in the breadcrumb', () => {
    const { fixture } = setup({ uid: 'u1', role: 'admin', authenticated: true });
    const crumb = (fixture.nativeElement as HTMLElement).querySelector('nav[aria-label="Você está em"]')!;

    expect(crumb.textContent).toContain('Visão Geral');
  });

  it('opens the command palette from the topbar trigger', () => {
    const { fixture } = setup({ uid: 'u1', role: 'admin', authenticated: true });
    const trigger = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'button[aria-label="Buscar no painel (Ctrl ou Cmd K)"]',
    )!;
    trigger.click();
    fixture.detectChanges();

    const palette = fixture.debugElement.query(By.directive(AdminCommandPaletteComponent))
      .componentInstance as AdminCommandPaletteComponent;
    expect(palette.open()).toBe(true);
  });

  it('groups the sidebar into Editorial and Administração sections', () => {
    const { fixture } = setup({ uid: 'u1', role: 'admin', authenticated: true });
    const aside = (fixture.nativeElement as HTMLElement).querySelector('aside[aria-label="Menu administrativo"]')!;

    expect(aside.querySelector('[data-part="group-editorial"]')?.textContent).toContain('Editorial');
    expect(aside.querySelector('[data-part="group-admin"]')?.textContent).toContain('Administração');
  });

  it('shows the signed-in user and role in the sidebar footer', () => {
    const { fixture } = setup({
      uid: 'u1',
      display_name: 'Matheus Diniz',
      email: 'matheus@lamed148.com.br',
      role: 'admin',
      authenticated: true,
    });
    const footer = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="admin-user-footer"]');

    expect(footer?.textContent).toContain('Matheus Diniz');
    expect(footer?.textContent).toContain('Admin');
  });

  it('shows an icon for every item in the mobile drawer', () => {
    const { fixture } = setup({ uid: 'u1', role: 'admin', authenticated: true });
    const host = fixture.nativeElement as HTMLElement;
    (host.querySelector('button[aria-label="Abrir menu administrativo"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(host.querySelectorAll('nav[aria-label="Navegação móvel do painel"] lmd-icon').length).toBe(7);
  });

  it('moves focus into the mobile drawer on open and returns it to the trigger on close', async () => {
    const { fixture } = setup({ uid: 'u1', role: 'admin', authenticated: true });
    const host = fixture.nativeElement as HTMLElement;
    const trigger = host.querySelector('button[aria-label="Abrir menu administrativo"]') as HTMLButtonElement;
    trigger.click();
    fixture.detectChanges();
    await fixture.whenStable();

    const drawer = host.querySelector('aside[aria-label="Menu administrativo móvel"]') as HTMLElement;
    expect(drawer.contains(document.activeElement)).toBe(true);

    fixture.componentInstance.onEscape();
    fixture.detectChanges();
    expect(document.activeElement).toBe(trigger);
  });

  it('keeps Tab focus inside the mobile drawer', async () => {
    const { fixture } = setup({ uid: 'u1', role: 'admin', authenticated: true });
    const host = fixture.nativeElement as HTMLElement;
    (host.querySelector('button[aria-label="Abrir menu administrativo"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();

    const drawer = host.querySelector('aside[aria-label="Menu administrativo móvel"]') as HTMLElement;
    const focusable = Array.from(drawer.querySelectorAll<HTMLElement>('a[href], button'));
    focusable[focusable.length - 1].focus();
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    document.dispatchEvent(tab);

    expect(drawer.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).toBe(focusable[0]);
  });
});

