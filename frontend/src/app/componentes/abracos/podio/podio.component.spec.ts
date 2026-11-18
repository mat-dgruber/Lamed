import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PodioComponent } from './podio.component';
import { TeenBase } from '../../../services/teen-bases.service';

describe('PodioComponent', () => {
  let component: PodioComponent;
  let fixture: ComponentFixture<PodioComponent>;

  const mockBases: TeenBase[] = [
    { normalized_key: '1', name: 'Base A', city: 'São Paulo', uf: 'SP', hugs_count: 20, active: true },
    { normalized_key: '2', name: 'Base B', city: 'Curitiba', uf: 'PR', hugs_count: 10, active: true }
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PodioComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(PodioComponent);
    component = fixture.componentInstance;
    component.bases = mockBases;
    fixture.detectChanges();
  });

  it('should render items correctly', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelectorAll('.po-fila').length).toBe(2);
    expect(compiled.textContent).toContain('Base A');
    expect(compiled.textContent).toContain('Base B');
  });

  it('should render proportional bar widths and percentages', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const bars = compiled.querySelectorAll<HTMLElement>('.po-barra');
    expect(bars[0].style.transform).toBe('scaleX(1)');
    expect(bars[1].style.transform).toBe('scaleX(0.5)');

    const cifras = compiled.querySelectorAll<HTMLElement>('.po-cifra');
    expect(cifras[0].textContent?.trim()).toBe('67 %');
    expect(cifras[1].textContent?.trim()).toBe('33 %');
  });

  it('should mark the leader row', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const rows = compiled.querySelectorAll('.po-fila');
    expect(rows[0].classList.contains('is-lider')).toBeTrue();
    expect(rows[1].classList.contains('is-lider')).toBeFalse();
  });
});
