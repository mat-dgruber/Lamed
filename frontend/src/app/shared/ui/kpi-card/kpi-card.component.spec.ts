import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { KpiCardComponent } from './kpi-card.component';

describe('KpiCardComponent', () => {
  it('renders numeric KPI with tabular-nums, label and hint', async () => {
    await TestBed.configureTestingModule({
      imports: [KpiCardComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(KpiCardComponent);
    fixture.componentRef.setInput('label', 'Total de Abraços');
    fixture.componentRef.setInput('value', 148);
    fixture.componentRef.setInput('hint', 'Em 27 estados');
    fixture.detectChanges();

    const valueEl = fixture.nativeElement.querySelector('.tabular-nums') as HTMLElement;
    expect(valueEl).not.toBeNull();
    expect(valueEl.textContent?.trim()).toBe('148');
    expect(fixture.nativeElement.textContent).toContain('Total de Abraços');
    expect(fixture.nativeElement.textContent).toContain('Em 27 estados');
  });
});
