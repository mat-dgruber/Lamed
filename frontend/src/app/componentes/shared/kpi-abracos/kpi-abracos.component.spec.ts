import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { KpiAbracosComponent } from './kpi-abracos.component';
import { TeenBasesService } from '../../../services/teen-bases.service';
import { of, throwError } from 'rxjs';

const SUMMARY = { uf_counts: { SP: 10, RJ: 5 }, total_bases: 15, total_hugs: 30, top_bases: [] };

describe('KpiAbracosComponent', () => {
  let fixture: ComponentFixture<KpiAbracosComponent>;
  let teenBasesService: TeenBasesService;

  async function setup(getSummaryImpl: () => ReturnType<TeenBasesService['getSummary']>) {
    await TestBed.configureTestingModule({
      imports: [KpiAbracosComponent, HttpClientTestingModule],
      providers: [provideRouter([])],
    }).compileComponents();

    teenBasesService = TestBed.inject(TeenBasesService);
    spyOn(teenBasesService, 'getSummary').and.callFake(getSummaryImpl);
    fixture = TestBed.createComponent(KpiAbracosComponent);
    fixture.detectChanges();
  }

  it('should create', async () => {
    await setup(() => of({ ...SUMMARY }));
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should render 3 KPI values and the /abracos CTA link', async () => {
    await setup(() => of({ ...SUMMARY }));
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('15'); // total_bases
    expect(el.textContent).toContain('30'); // total_hugs
    expect(el.textContent).toContain('SP'); // top estado
    const cta = el.querySelector('a[routerlink="/abracos"]');
    expect(cta).toBeTruthy();
  });

  it('should stay hidden (no cards) when getSummary errors', async () => {
    await setup(() => throwError(() => new Error('boom')));
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.kpi-card')).toBeNull();
    expect(el.querySelector('app-kpi-abracos .kpi-grid')).toBeNull();
  });

  it('should show em dash for top estado when uf_counts is empty', async () => {
    await setup(() => of({ uf_counts: {}, total_bases: 0, total_hugs: 0, top_bases: [] }));
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('—');
  });
});
