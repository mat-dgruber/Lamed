import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AbracosKpisData, KpiAbracosComponent } from './kpi-abracos.component';

describe('KpiAbracosComponent', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders 4 KPI cards when kpis input is provided', async () => {
    await TestBed.configureTestingModule({
      imports: [KpiAbracosComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(KpiAbracosComponent);
    const data: AbracosKpisData = {
      total_hugs: 540,
      total_bases: 120,
      ufs_reached: 21,
      countries_reached: 4,
    };
    fixture.componentRef.setInput('kpis', data);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('540');
    expect(fixture.nativeElement.textContent).toContain('120');
    expect(fixture.nativeElement.textContent).toContain('21 / 27');
    expect(fixture.nativeElement.textContent).toContain('4');
  });

  it('renders neutral placeholder during SSR when clientOnly is true', async () => {
    await TestBed.configureTestingModule({
      imports: [KpiAbracosComponent],
      providers: [{ provide: PLATFORM_ID, useValue: 'server' }],
    }).compileComponents();

    const fixture = TestBed.createComponent(KpiAbracosComponent);
    fixture.componentRef.setInput('clientOnly', true);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-kpi-placeholder]')).not.toBeNull();
  });

  it('fetches KPIs on browser when clientOnly and autoFetch are enabled and handles fetch errors', async () => {
    const payload: AbracosKpisData = {
      total_hugs: 100,
      total_bases: 25,
      ufs_reached: 12,
      countries_reached: 2,
    };
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify(payload), { status: 200 }),
    );

    await TestBed.configureTestingModule({
      imports: [KpiAbracosComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(KpiAbracosComponent);
    const loadedSpy = vi.fn();
    fixture.componentInstance.loaded.subscribe(loadedSpy);
    fixture.componentRef.setInput('clientOnly', true);
    fixture.componentRef.setInput('autoFetch', true);
    fixture.detectChanges();
    await vi.waitFor(() => expect(loadedSpy).toHaveBeenCalledWith(payload));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('100');

    // Simulate HTTP failure on manual reload
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('fail', { status: 503 }));
    const fixtureErr = TestBed.createComponent(KpiAbracosComponent);
    await fixtureErr.componentInstance.loadKpis();
    fixtureErr.detectChanges();
    expect(fixtureErr.nativeElement.textContent).toContain('Indicadores em atualização');
  });
});
