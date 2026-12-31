import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { VerticalSwitcherComponent } from './vertical-switcher.component';

@Component({ standalone: true, template: '' })
class DummyRouteComponent {}

describe('VerticalSwitcherComponent', () => {
  it('renders semantic links to / and /exploradores with minimum 44px touch target classes', async () => {
    await TestBed.configureTestingModule({
      imports: [VerticalSwitcherComponent],
      providers: [
        provideRouter([
          { path: '', component: DummyRouteComponent },
          { path: 'exploradores', component: DummyRouteComponent },
        ]),
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(VerticalSwitcherComponent);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const adolescentesLink = el.querySelector('a[href="/"]') as HTMLAnchorElement;
    const exploradoresLink = el.querySelector('a[href="/exploradores"]') as HTMLAnchorElement;

    expect(adolescentesLink).not.toBeNull();
    expect(adolescentesLink.textContent?.trim()).toBe('Adolescentes');
    expect(adolescentesLink.className).toContain('min-h-[2.75rem]');
    expect(adolescentesLink.getAttribute('aria-current')).toBe('page');

    expect(exploradoresLink).not.toBeNull();
    expect(exploradoresLink.textContent?.trim()).toBe('Exploradores');
    expect(exploradoresLink.className).toContain('min-h-[2.75rem]');
    expect(exploradoresLink.getAttribute('aria-current')).toBeNull();
  });

  it('respects explicit active input to mark aria-current="page"', async () => {
    await TestBed.configureTestingModule({
      imports: [VerticalSwitcherComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(VerticalSwitcherComponent);
    fixture.componentRef.setInput('active', 'exploradores');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const adolescentesLink = el.querySelector('a[href="/"]') as HTMLAnchorElement;
    const exploradoresLink = el.querySelector('a[href="/exploradores"]') as HTMLAnchorElement;

    expect(adolescentesLink.getAttribute('aria-current')).toBeNull();
    expect(exploradoresLink.getAttribute('aria-current')).toBe('page');
  });

  it('detects exploradores vertical from the active router URL when active input is omitted', async () => {
    await TestBed.configureTestingModule({
      imports: [VerticalSwitcherComponent],
      providers: [
        provideRouter([
          { path: '', component: DummyRouteComponent },
          { path: 'exploradores', component: DummyRouteComponent },
          { path: 'exploradores/artigos', component: DummyRouteComponent },
        ]),
      ],
    }).compileComponents();

    const router = TestBed.inject(Router);
    await router.navigateByUrl('/exploradores/artigos');

    const fixture = TestBed.createComponent(VerticalSwitcherComponent);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('a[href="/"]')?.getAttribute('aria-current')).toBeNull();
    expect(el.querySelector('a[href="/exploradores"]')?.getAttribute('aria-current')).toBe('page');

    await router.navigateByUrl('/');
    fixture.detectChanges();

    expect(el.querySelector('a[href="/"]')?.getAttribute('aria-current')).toBe('page');
    expect(el.querySelector('a[href="/exploradores"]')?.getAttribute('aria-current')).toBeNull();
  });

  it('does not suppress focus outline on links', async () => {
    await TestBed.configureTestingModule({
      imports: [VerticalSwitcherComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(VerticalSwitcherComponent);
    fixture.detectChanges();

    const links = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('a'),
    ) as HTMLAnchorElement[];
    for (const link of links) {
      expect(link.className).not.toMatch(/(^|\s)(focus(-visible)?:)?outline-none(\s|$)/);
    }
  });
});
