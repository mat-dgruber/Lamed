import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { AppComponent } from './app.component';
import { routes } from './app.routes';

describe('AppComponent', () => {
  it('should create the app, render landmarks and navigate to initial route', async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideRouter(routes)],
    }).compileComponents();

    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(AppComponent);
    await router.navigateByUrl('/');
    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.brandName()).toBe('Lamed');
    expect(compiled.querySelector('a[href="#main-content"]')?.textContent).toContain(
      'Pular para o conteúdo principal',
    );
    expect(compiled.querySelector('header nav[aria-label="Navegação principal"]')).not.toBeNull();
    expect(compiled.querySelector('main#main-content h1')?.textContent).toContain(
      'Lamed — Estudos Bíblicos',
    );
    expect(compiled.querySelector('footer')?.textContent).toContain('Lamed — Estudos Bíblicos');
  });
});
