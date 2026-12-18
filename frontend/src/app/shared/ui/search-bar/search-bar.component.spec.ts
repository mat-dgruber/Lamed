import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SearchBarComponent } from './search-bar.component';

@Component({ standalone: true, template: '' })
class DummyComponent {}

describe('SearchBarComponent', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders form role="search", debounces input changes and clears with 44px button', async () => {
    await TestBed.configureTestingModule({
      imports: [SearchBarComponent],
      providers: [provideRouter([{ path: '**', component: DummyComponent }])],
    }).compileComponents();

    const fixture = TestBed.createComponent(SearchBarComponent);
    const searchSpy = vi.fn();
    const submitSpy = vi.fn();
    fixture.componentInstance.searchChange.subscribe(searchSpy);
    fixture.componentInstance.submitted.subscribe(submitSpy);
    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector('form[role="search"]') as HTMLFormElement;
    const inputEl = fixture.nativeElement.querySelector('input[type="search"]') as HTMLInputElement;
    expect(form).not.toBeNull();
    expect(inputEl.getAttribute('inputmode')).toBe('search');

    inputEl.value = 'Daniel';
    inputEl.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(searchSpy).not.toHaveBeenCalled();
    vi.advanceTimersByTime(260);
    expect(searchSpy).toHaveBeenCalledWith('Daniel');

    // Submit immediately trims and emits submitted
    inputEl.value = '  Marcos  ';
    inputEl.dispatchEvent(new Event('input'));
    form.dispatchEvent(new Event('submit'));
    expect(submitSpy).toHaveBeenCalledWith('Marcos');

    const clearBtn = fixture.nativeElement.querySelector(
      'button[aria-label="Limpar busca"]',
    ) as HTMLButtonElement;
    expect(clearBtn).not.toBeNull();
    clearBtn.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.value()).toBe('');
    expect(searchSpy).toHaveBeenCalledWith('');
    expect(document.activeElement).toBe(inputEl);
  });

  it('hydrates from queryParams and syncs URL on submit when syncQueryParam is set', async () => {
    await TestBed.configureTestingModule({
      imports: [SearchBarComponent],
      providers: [
        provideRouter([{ path: '**', component: DummyComponent }]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParams: { q: 'Gênesis' } } },
        },
      ],
    }).compileComponents();

    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate');
    const fixture = TestBed.createComponent(SearchBarComponent);
    fixture.componentRef.setInput('syncQueryParam', 'q');
    fixture.detectChanges();

    expect(fixture.componentInstance.value()).toBe('Gênesis');

    const form = fixture.nativeElement.querySelector('form[role="search"]') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    expect(navigateSpy).toHaveBeenCalledWith([], {
      queryParams: { q: 'Gênesis' },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  });
});
