import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { Abbracos } from './abracos';
import { TeenBasesService } from '../../services/teen-bases.service';
import { of, throwError } from 'rxjs';

const SUMMARY = {
  uf_counts: { SP: 2 },
  total_bases: 1,
  total_hugs: 5,
  top_bases: [],
};

describe('Abbracos Component', () => {
  let component: Abbracos;
  let fixture: ComponentFixture<Abbracos>;
  let teenBasesService: TeenBasesService;
  let getSummarySpy: jasmine.Spy;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Abbracos, HttpClientTestingModule],
    }).compileComponents();

    teenBasesService = TestBed.inject(TeenBasesService);
    getSummarySpy = spyOn(teenBasesService, 'getSummary').and.returnValue(of({ ...SUMMARY }));
    fixture = TestBed.createComponent(Abbracos);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create and load summary', () => {
    expect(component).toBeTruthy();
    expect(component.summary()?.total_hugs).toBe(5);
    expect(component.loading()).toBeFalse();
  });

  it('should show empty state without crashing when top_bases is empty', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(component.summary()?.top_bases).toEqual([]);
    expect(el.querySelector('app-podio')).toBeTruthy();
    expect(el.querySelector('app-mapa-brasil')).toBeTruthy();
    expect(el.querySelector('.empty-message')).toBeTruthy();
  });

  it('should set error, show message and retry via loadData()', () => {
    getSummarySpy.and.returnValue(throwError(() => new Error('boom')));
    component.loadData();
    fixture.detectChanges();

    expect(component.error()).toBeTruthy();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.error-message')).toBeTruthy();

    getSummarySpy.calls.reset();
    getSummarySpy.and.returnValue(of({ ...SUMMARY }));
    const retry: HTMLButtonElement = el.querySelector('.retry-button')!;
    retry.click();
    fixture.detectChanges();

    expect(getSummarySpy).toHaveBeenCalled();
    expect(component.error()).toBeNull();
    expect(component.summary()?.total_hugs).toBe(5);
  });

  it('should call submitRequest and set submitted when form is valid', () => {
    const spy = spyOn(teenBasesService, 'submitRequest').and.returnValue(of({ message: 'ok' }));
    component.form.setValue({
      base_name: 'Base Centro',
      city: 'São Paulo',
      uf: 'SP',
      church: 'Igreja X',
      message: 'Quero pedir oração',
      author_name: 'Maria',
      honeypot: '',
    });

    component.submit();
    fixture.detectChanges();

    expect(spy).toHaveBeenCalled();
    const payload = spy.calls.mostRecent().args[0];
    expect(payload.base_name).toBe('Base Centro');
    expect(payload.honeypot).toBe('');
    expect(Object.keys(payload)).not.toContain('contact');
    expect(component.submitted()).toBeTrue();
    expect(component.submitError()).toBeNull();
  });

  it('should NOT call submitRequest when form is invalid', () => {
    const spy = spyOn(teenBasesService, 'submitRequest');
    component.form.setValue({
      base_name: '',
      city: '',
      uf: '',
      church: '',
      message: '',
      author_name: '',
      honeypot: '',
    });

    component.submit();
    fixture.detectChanges();

    expect(spy).not.toHaveBeenCalled();
    expect(component.submitted()).toBeFalse();
  });
});
