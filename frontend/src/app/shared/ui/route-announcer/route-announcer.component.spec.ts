import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { RouteAnnouncerComponent } from './route-announcer.component';

@Component({ standalone: true, template: '<h1>Artigos</h1>' })
class DummyArtigosComponent {}

describe('RouteAnnouncerComponent', () => {
  it('renders an aria-live polite region and announces page title on navigation', async () => {
    await TestBed.configureTestingModule({
      imports: [RouteAnnouncerComponent],
      providers: [
        provideRouter([
          { path: 'artigos', component: DummyArtigosComponent, title: 'Artigos — Lamed' },
        ]),
      ],
    }).compileComponents();

    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(RouteAnnouncerComponent);
    fixture.detectChanges();

    const region = fixture.nativeElement.querySelector('[aria-live="polite"]') as HTMLElement;
    expect(region).not.toBeNull();

    await router.navigateByUrl('/artigos');
    fixture.detectChanges();

    expect(region.textContent).toContain('Artigos — Lamed');
  });
});
