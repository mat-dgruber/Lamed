import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { LmdPageHeaderComponent } from './page-header.component';

describe('LmdPageHeaderComponent', () => {
  const setup = (inputs: { title: string; eyebrow?: string; subtitle?: string }) => {
    const fixture = TestBed.createComponent(LmdPageHeaderComponent);
    fixture.componentRef.setInput('title', inputs.title);
    fixture.componentRef.setInput('eyebrow', inputs.eyebrow ?? '');
    fixture.componentRef.setInput('subtitle', inputs.subtitle ?? '');
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  it('renders exactly one h1 with the title', async () => {
    await TestBed.configureTestingModule({ imports: [LmdPageHeaderComponent] }).compileComponents();

    const el = setup({ title: 'Artigos' });

    const headings = el.querySelectorAll('h1');
    expect(headings.length).toBe(1);
    expect(headings[0].textContent?.trim()).toBe('Artigos');
  });

  it('renders eyebrow and subtitle when given', async () => {
    await TestBed.configureTestingModule({ imports: [LmdPageHeaderComponent] }).compileComponents();

    const el = setup({ title: 'Artigos', eyebrow: 'Editorial', subtitle: '143 artigos' });

    expect(el.textContent).toContain('Editorial');
    expect(el.textContent).toContain('143 artigos');
  });

  it('omits eyebrow and subtitle elements when empty', async () => {
    await TestBed.configureTestingModule({ imports: [LmdPageHeaderComponent] }).compileComponents();

    const el = setup({ title: 'Artigos' });

    expect(el.querySelector('[data-part="eyebrow"]')).toBeNull();
    expect(el.querySelector('[data-part="subtitle"]')).toBeNull();
  });
});
