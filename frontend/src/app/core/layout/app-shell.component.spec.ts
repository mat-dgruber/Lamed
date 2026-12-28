import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppShellComponent, LAMED_SOCIAL_LINKS } from './index';

@Component({ standalone: true, template: '' })
class DummyRouteComponent {}

@Component({
  standalone: true,
  imports: [AppShellComponent],
  template: `
    <lmd-app-shell>
      <h1>Conteúdo Principal</h1>
    </lmd-app-shell>
  `,
})
class HostComponent {}

describe('AppShellComponent', () => {
  afterEach(() => {
    document.body.style.overflow = '';
    document.querySelectorAll('script[data-lmd-vlibras], [vw]').forEach((el) => el.remove());
  });

  it('renders sticky navbar, landmarks, all required nav links, footer #2c1e10, social @Lamed148 and email on inner routes', async () => {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [provideRouter([{ path: 'artigos', component: DummyRouteComponent }])],
    }).compileComponents();

    const router = TestBed.inject(Router);
    await router.navigateByUrl('/artigos');

    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('lmd-skip-link')).not.toBeNull();
    expect(el.querySelector('lmd-route-announcer')).not.toBeNull();
    expect(el.querySelector('lmd-back-to-top')).not.toBeNull();
    expect(el.querySelector('lmd-toast-region')).not.toBeNull();
    expect(el.querySelector('lmd-theme-switcher')).not.toBeNull();
    expect(el.querySelector('main#main-content h1')?.textContent).toContain('Conteúdo Principal');

    const nav = el.querySelector('header nav[aria-label="Navegação principal"]') as HTMLElement;
    expect(nav).not.toBeNull();
    for (const label of [
      'Artigos',
      'Materiais Extras',
      'Vídeos',
      'Abraços',
      'Sobre',
    ]) {
      expect(nav.textContent).toContain(label);
    }
    expect(nav.textContent).not.toContain('Guia de Estudos');
    const apoieLink = el.querySelector('header a[href="/apoie"]') as HTMLElement;
    expect(apoieLink).not.toBeNull();
    expect(apoieLink.textContent).toContain('Apoie');

    const footer = el.querySelector('footer') as HTMLElement;
    expect(footer.textContent).toContain('lamedchanel@gmail.com');
    expect(footer.textContent).toContain('@Lamed148');
    expect(LAMED_SOCIAL_LINKS.length).toBe(3);
  });

  it('opens mobile drawer menu and loads VLibras only on opt-in click', async () => {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [provideRouter([{ path: 'artigos', component: DummyRouteComponent }])],
    }).compileComponents();

    const router = TestBed.inject(Router);
    await router.navigateByUrl('/artigos');

    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();

    // 0 KB VLibras initially
    expect(document.querySelector('script[data-lmd-vlibras]')).toBeNull();

    // Open mobile menu drawer
    const menuBtn = fixture.nativeElement.querySelector(
      'button[aria-label="Abrir menu de navegação"]',
    ) as HTMLButtonElement;
    menuBtn.click();
    fixture.detectChanges();

    const drawer = document.body.querySelector('[data-lmd-drawer-panel]') as HTMLElement;
    expect(drawer).not.toBeNull();
    expect(drawer.textContent).toContain('Materiais Extras');

    // Close drawer via Escape before clicking Libras in footer
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();

    const librasBtn = fixture.nativeElement.querySelector(
      'button[data-vlibras-trigger]',
    ) as HTMLButtonElement;
    expect(librasBtn.textContent).toContain('Ativar Libras');
    librasBtn.click();
    fixture.detectChanges();

    const script = document.querySelector('script[data-lmd-vlibras]') as HTMLScriptElement;
    expect(script).not.toBeNull();
    expect(script.src).toContain('https://vlibras.gov.br/app/vlibras-plugin.js');
    expect(document.querySelector('[vw]')).not.toBeNull();

    // Simulate script load instantiating VLibras.Widget
    const widgetSpy = vi.fn();
    (window as unknown as { VLibras?: { Widget: unknown } }).VLibras = { Widget: widgetSpy };
    script.onload?.(new Event('load'));
    expect(widgetSpy).toHaveBeenCalledWith('https://vlibras.gov.br/app');
  });

  it('hides duplicate global header and renders full-bleed main on Home route (/)', async () => {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('header.lmd-navbar')).toBeNull();
    const main = el.querySelector('main#main-content') as HTMLElement;
    expect(main.className).toContain('w-full');
    expect(main.className).not.toContain('max-w-6xl');
  });

  it('footer: sem RSS, Libras fora do grupo de redes e Institucional em duas colunas', async () => {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const footer = el.querySelector('footer') as HTMLElement;

    expect(footer.querySelector('a[href="/rss.xml"]')).toBeNull();

    const socialRow = footer.querySelector('[data-social-row]') as HTMLElement;
    expect(socialRow).not.toBeNull();
    expect(socialRow.querySelector('[data-vlibras-trigger]')).toBeNull();
    expect(socialRow.querySelectorAll('a[target="_blank"]').length).toBe(LAMED_SOCIAL_LINKS.length);

    expect(footer.querySelector('[data-vlibras-trigger]')).not.toBeNull();

    const institutionalList = footer.querySelector('[data-institutional-list]') as HTMLElement;
    expect(institutionalList).not.toBeNull();
    expect(institutionalList.className).toContain('grid-cols-2');
  });

  it('hides global header and footer on /admin routes', async () => {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [
        provideRouter([
          { path: 'admin', component: DummyRouteComponent },
          { path: 'admin/login', component: DummyRouteComponent },
        ]),
      ],
    }).compileComponents();

    const router = TestBed.inject(Router);
    await router.navigateByUrl('/admin/login');

    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('header.lmd-navbar')).toBeNull();
    expect(el.querySelector('footer.lmd-footer')).toBeNull();
    expect(el.querySelector('main#main-content h1')?.textContent).toContain('Conteúdo Principal');
  });

  it('gives admin routes a full-width main, without the public max-width container', async () => {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [
        provideRouter([
          { path: 'admin', component: DummyRouteComponent },
          { path: 'admin/login', component: DummyRouteComponent },
        ]),
      ],
    }).compileComponents();

    const router = TestBed.inject(Router);
    await router.navigateByUrl('/admin/login');

    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();

    const main = (fixture.nativeElement as HTMLElement).querySelector('main#main-content') as HTMLElement;
    expect(main.classList).not.toContain('max-w-7xl');
  });

  it('hides global wine navbar, max-w-7xl container, nested main landmark, and wine footer on /exploradores routes', async () => {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [
        provideRouter([
          { path: 'exploradores', component: DummyRouteComponent },
          { path: 'exploradores/artigos', component: DummyRouteComponent },
        ]),
      ],
    }).compileComponents();

    const router = TestBed.inject(Router);
    await router.navigateByUrl('/exploradores/artigos');

    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('header.lmd-navbar')).toBeNull();
    expect(el.querySelector('footer.lmd-footer')).toBeNull();
    expect(el.querySelector('main')).toBeNull();
    expect(el.querySelector('#main-content')).toBeNull();

    const wrapper = el.querySelector('div.w-full.flex-1') as HTMLElement;
    expect(wrapper).not.toBeNull();
    expect(wrapper.classList).not.toContain('max-w-7xl');
    expect(wrapper.querySelector('h1')?.textContent).toContain('Conteúdo Principal');
  });

  it('renders VerticalSwitcherComponent in the global navbar on Adolescentes inner pages', async () => {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [provideRouter([{ path: 'artigos', component: DummyRouteComponent }])],
    }).compileComponents();

    const router = TestBed.inject(Router);
    await router.navigateByUrl('/artigos');

    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();

    const switcher = (fixture.nativeElement as HTMLElement).querySelector(
      'header lmd-vertical-switcher',
    ) as HTMLElement;
    expect(switcher).not.toBeNull();
    expect(switcher.querySelector('a[href="/"]')?.getAttribute('aria-current')).toBe('page');
    expect(switcher.querySelector('a[href="/exploradores"]')).not.toBeNull();
  });
});
