import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { PillButtonComponent } from './pill-button.component';

describe('PillButtonComponent', () => {
  it('supports variants, emits click when enabled, and blocks click when disabled or loading', async () => {
    await TestBed.configureTestingModule({
      imports: [PillButtonComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(PillButtonComponent);
    const clickSpy = vi.fn();
    fixture.componentInstance.clicked.subscribe(clickSpy);
    fixture.componentRef.setInput('variant', 'wine');
    fixture.detectChanges();

    const btn = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    expect(btn.getAttribute('data-variant')).toBe('wine');
    btn.click();
    expect(clickSpy).toHaveBeenCalledTimes(1);

    fixture.componentRef.setInput('loading', true);
    fixture.detectChanges();
    expect(btn.getAttribute('aria-busy')).toBe('true');
    expect(btn.disabled).toBe(true);
    btn.click();
    expect(clickSpy).toHaveBeenCalledTimes(1);

    fixture.componentRef.setInput('loading', false);
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();
    expect(btn.disabled).toBe(true);
    fixture.componentInstance.onClick(new MouseEvent('click'));
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });

  it('renders anchor link when routerLink or href is set', async () => {
    await TestBed.configureTestingModule({
      imports: [PillButtonComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(PillButtonComponent);
    fixture.componentRef.setInput('href', 'https://lamed148.com.br');
    fixture.detectChanges();

    const anchor = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
    expect(anchor.getAttribute('href')).toBe('https://lamed148.com.br');
  });

  it('supports the inverse variant for dark (sculpt) backgrounds', async () => {
    await TestBed.configureTestingModule({
      imports: [PillButtonComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(PillButtonComponent);
    fixture.componentRef.setInput('variant', 'inverse');
    fixture.detectChanges();

    const btn = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    expect(btn.getAttribute('data-variant')).toBe('inverse');
  });
});
