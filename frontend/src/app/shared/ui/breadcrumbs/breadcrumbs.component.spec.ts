import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';
import { BreadcrumbItem, BreadcrumbsComponent } from './breadcrumbs.component';

@Component({ standalone: true, template: '<p>Page</p>' })
class DummyPageComponent {}

describe('BreadcrumbsComponent', () => {
  afterEach(() => {
    document.head.querySelectorAll('script[data-lmd-breadcrumbs]').forEach((el) => el.remove());
  });

  it('renders breadcrumb navigation and injects BreadcrumbList JSON-LD on public routes', async () => {
    await TestBed.configureTestingModule({
      imports: [BreadcrumbsComponent],
      providers: [
        provideRouter([
          { path: 'artigos', component: DummyPageComponent },
          { path: 'admin/artigos', component: DummyPageComponent },
        ]),
      ],
    }).compileComponents();

    const router = TestBed.inject(Router);
    await router.navigateByUrl('/artigos');

    const fixture = TestBed.createComponent(BreadcrumbsComponent);
    const items: BreadcrumbItem[] = [
      { label: 'Início', url: '/' },
      { label: 'Artigos', url: '/artigos' },
      { label: 'Daniel 6' },
    ];
    fixture.componentRef.setInput('items', items);
    fixture.detectChanges();

    const nav = fixture.nativeElement.querySelector('nav[aria-label="Breadcrumb"]');
    expect(nav).not.toBeNull();
    const current = fixture.nativeElement.querySelector('[aria-current="page"]');
    expect(current?.textContent?.trim()).toBe('Daniel 6');

    const script = document.head.querySelector('script[data-lmd-breadcrumbs]');
    expect(script).not.toBeNull();
    const parsed = JSON.parse(script?.textContent ?? '{}');
    expect(parsed['@type']).toBe('BreadcrumbList');
    expect(parsed.itemListElement.length).toBe(3);

    fixture.destroy();
    expect(document.head.querySelector('script[data-lmd-breadcrumbs]')).toBeNull();
  });

  it('automatically disables JSON-LD emission on /admin/* routes', async () => {
    await TestBed.configureTestingModule({
      imports: [BreadcrumbsComponent],
      providers: [provideRouter([{ path: 'admin/artigos', component: DummyPageComponent }])],
    }).compileComponents();

    const router = TestBed.inject(Router);
    await router.navigateByUrl('/admin/artigos');

    const fixture = TestBed.createComponent(BreadcrumbsComponent);
    fixture.componentRef.setInput('items', [
      { label: 'Admin', url: '/admin' },
      { label: 'Artigos' },
    ]);
    fixture.detectChanges();

    expect(fixture.componentInstance.shouldEmitJsonLd()).toBe(false);
    expect(document.head.querySelector('script[data-lmd-breadcrumbs]')).toBeNull();
  });
});
