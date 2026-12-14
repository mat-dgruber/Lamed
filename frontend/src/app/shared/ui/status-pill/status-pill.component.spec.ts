import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { LmdStatusPillComponent, PillTone } from './status-pill.component';

@Component({
  standalone: true,
  imports: [LmdStatusPillComponent],
  template: `<lmd-status-pill [tone]="tone">Publicado</lmd-status-pill>`,
})
class HostComponent {
  tone: PillTone = 'success';
}

describe('LmdStatusPillComponent', () => {
  it('shows the projected text as the status label, so state is never conveyed by color alone', async () => {
    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.textContent?.trim()).toBe('Publicado');
  });

  it('exposes the tone as a data attribute for styling and tests', async () => {
    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.tone = 'warning';
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-tone]')!.getAttribute('data-tone')).toBe('warning');
  });

  it('defaults to the neutral tone', async () => {
    await TestBed.configureTestingModule({ imports: [LmdStatusPillComponent] }).compileComponents();

    const fixture = TestBed.createComponent(LmdStatusPillComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-tone]')!.getAttribute('data-tone')).toBe('neutral');
  });
});
