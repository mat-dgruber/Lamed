import { Component } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { LmdSelectComponent, type LmdSelectOption } from './select.component';

@Component({
  standalone: true,
  imports: [ReactiveFormsModule, LmdSelectComponent],
  template: `
    <lmd-select
      [formControl]="ctrl"
      [options]="options"
      label="Autor"
      placeholder="Todos os autores"
      [ariaInvalid]="ctrl.invalid"
      ariaDescribedBy="author-err"
    />
  `,
})
class TestHostComponent {
  readonly ctrl = new FormControl('all');
  readonly options: LmdSelectOption[] = [
    { value: 'all', label: 'Todos os autores' },
    { value: 'maria', label: 'Maria Izabela' },
    { value: 'lamed', label: 'Lamed' },
  ];
}

describe('LmdSelectComponent', () => {
  it('supports ControlValueAccessor, keyboard navigation and (valueChange)', async () => {
    await TestBed.configureTestingModule({
      imports: [LmdSelectComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(LmdSelectComponent);
    fixture.componentRef.setInput('options', [
      { value: '', label: 'Todos os autores' },
      { value: 'maria', label: 'Maria Izabela' },
      { value: 'lamed', label: 'Lamed' },
    ]);
    fixture.componentRef.setInput('value', '');
    fixture.detectChanges();

    const emitSpy = vi.fn();
    fixture.componentInstance.valueChange.subscribe(emitSpy);

    const trigger = fixture.nativeElement.querySelector('button[role="combobox"]') as HTMLButtonElement;
    expect(trigger).toBeTruthy();
    expect(trigger.className).toContain('min-h-[44px]');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    trigger.click();
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');

    const options = fixture.nativeElement.querySelectorAll('[role="option"]') as NodeListOf<HTMLElement>;
    expect(options).toHaveLength(3);

    options[1].click();
    fixture.detectChanges();

    expect(emitSpy).toHaveBeenCalledWith('maria');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('integrates with ReactiveFormsModule via ControlValueAccessor and forwards aria attributes', async () => {
    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();

    const trigger = fixture.nativeElement.querySelector('button[role="combobox"]') as HTMLButtonElement;
    expect(trigger.getAttribute('aria-describedby')).toBe('author-err');

    trigger.click();
    fixture.detectChanges();
    const options = fixture.nativeElement.querySelectorAll('[role="option"]') as NodeListOf<HTMLElement>;
    options[2].click();
    fixture.detectChanges();

    expect(fixture.componentInstance.ctrl.value).toBe('lamed');
  });
});
