import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { Abbracos } from './abracos';
import { TeenBasesService } from '../../services/teen-bases.service';
import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { of, throwError } from 'rxjs';

const SUMMARY = { uf_counts: { SP: 2 }, total_bases: 1, total_hugs: 5, top_bases: [] };

describe('Abbracos Component', () => {
  let component: Abbracos;
  let fixture: ComponentFixture<Abbracos>;
  let teenBasesService: TeenBasesService;
  let getSummarySpy: jasmine.Spy;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [Abbracos, HttpClientTestingModule] }).compileComponents();
    teenBasesService = TestBed.inject(TeenBasesService);
    getSummarySpy = spyOn(teenBasesService, 'getSummary').and.returnValue(of({ ...SUMMARY }));
    fixture = TestBed.createComponent(Abbracos);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads summary', () => {
    expect(component.summary()?.total_hugs).toBe(5);
    expect(component.loading()).toBeFalse();
  });

  it('shows empty state when top_bases is empty', () => {
    expect(fixture.nativeElement.querySelector('app-podio')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.empty-message')).toBeTruthy();
  });

  it('filters top bases by UF and clears filter when there are no matches', () => {
    getSummarySpy.and.returnValue(of({
      ...SUMMARY,
      top_bases: [
        { normalized_key: 'sp', name: 'Base SP', city: 'São Paulo', uf: 'SP', hugs_count: 2, active: true },
        { normalized_key: 'rj', name: 'Base RJ', city: 'Rio', uf: 'RJ', hugs_count: 1, active: true },
      ],
    }));
    component.loadData();
    component.selectedUf.set('SP');
    expect(component.visibleBases().map((base) => base.uf)).toEqual(['SP']);
    fixture.detectChanges();
    component.selectedUf.set('AC');
    expect(component.visibleBases()).toEqual([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.clear-filter')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.empty-message').textContent).toContain('Nenhuma base');
    (fixture.nativeElement.querySelector('.clear-filter') as HTMLButtonElement).click();
    expect(component.visibleBases().length).toBe(2);
    expect(component.selectedUf()).toBeNull();
  });

  it('shows error and retries loadData()', () => {
    getSummarySpy.and.returnValue(throwError(() => new Error('boom')));
    component.loadData();
    fixture.detectChanges();
    expect(component.error()).toBeTruthy();
    const el: HTMLElement = fixture.nativeElement;
    getSummarySpy.and.returnValue(of({ ...SUMMARY }));
    (el.querySelector('.retry-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(component.error()).toBeNull();
    expect(component.summary()?.total_hugs).toBe(5);
  });

  it('enforces API message limit of 500 characters', () => {
    const message = component.form.controls.message;
    message.setValue('x'.repeat(500));
    expect(message.valid).toBeTrue();
    message.setValue('x'.repeat(501));
    expect(message.hasError('maxlength')).toBeTrue();
  });

  it('submits valid form', () => {
    const spy = spyOn(teenBasesService, 'submitRequest').and.returnValue(of({ message: 'ok' }));
    component.form.setValue({
      base_name: 'Base Centro', city: 'São Paulo', uf: 'SP', church: 'Igreja X',
      message: 'Quero pedir oração', author_name: 'Maria', honeypot: '',
    });
    component.submit();
    fixture.detectChanges();
    expect(spy).toHaveBeenCalled();
    expect(spy.calls.mostRecent().args[0].base_name).toBe('Base Centro');
    expect(component.submitted()).toBeTrue();
  });

  it('rejects invalid form', () => {
    const spy = spyOn(teenBasesService, 'submitRequest');
    component.form.reset();
    component.submit();
    expect(spy).not.toHaveBeenCalled();
    expect(component.submitted()).toBeFalse();
  });

  it('toggles UF filter when the same UF is selected twice', () => {
    component.toggleUf('SP');
    expect(component.selectedUf()).toBe('SP');
    component.toggleUf('SP');
    expect(component.selectedUf()).toBeNull();
  });

  it('rejects blank base name and city', () => {
    component.form.patchValue({ base_name: '   ', city: '  ', uf: 'SP' });
    expect(component.form.controls.base_name.invalid).toBeTrue();
    expect(component.form.controls.city.invalid).toBeTrue();
  });

  it('shows a specific message with Retry-After on 429', () => {
    const err = new HttpErrorResponse({ status: 429, headers: new HttpHeaders({ 'Retry-After': '1800' }) });
    spyOn(teenBasesService, 'submitRequest').and.returnValue(throwError(() => err));
    component.form.patchValue({ base_name: 'Base', city: 'Campinas', uf: 'SP' });
    component.submit();
    expect(component.submitError()).toContain('30 min');
    expect(component.submitting()).toBeFalse();
  });

  it('shows connection message when offline', () => {
    const err = new HttpErrorResponse({ status: 0 });
    spyOn(teenBasesService, 'submitRequest').and.returnValue(throwError(() => err));
    component.form.patchValue({ base_name: 'Base', city: 'Campinas', uf: 'SP' });
    component.submit();
    expect(component.submitError()).toContain('conexão');
  });

  it('renders inline errors for touched invalid required fields', () => {
    component.submit();
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('#base_name-error')).toBeTruthy();
    expect(el.querySelector('#city-error')).toBeTruthy();
    expect(el.querySelector('#uf-error')).toBeTruthy();
    expect(el.querySelector('#base_name')?.getAttribute('aria-invalid')).toBe('true');
  });

  it('filters by UF using the full bases list, not only the top 10', () => {
    getSummarySpy.and.returnValue(of({
      ...SUMMARY,
      top_bases: [{ normalized_key: 'rj', name: 'RJ', city: 'Rio', uf: 'RJ', hugs_count: 9, active: true }],
      bases: [
        { normalized_key: 'rj', name: 'RJ', city: 'Rio', uf: 'RJ', hugs_count: 9, active: true },
        { normalized_key: 'ac', name: 'AC', city: 'Rio Branco', uf: 'AC', hugs_count: 1, active: true },
      ],
    }));
    component.loadData();
    component.selectedUf.set('AC');
    expect(component.visibleBases().map((b) => b.uf)).toEqual(['AC']);
  });
});
