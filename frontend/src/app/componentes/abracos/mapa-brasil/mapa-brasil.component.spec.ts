import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MapaBrasilComponent } from './mapa-brasil.component';

describe('MapaBrasilComponent', () => {
  let component: MapaBrasilComponent;
  let fixture: ComponentFixture<MapaBrasilComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MapaBrasilComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(MapaBrasilComponent);
    component = fixture.componentInstance;
    component.ufCounts = { SP: 10, RJ: 5 };
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should emit ufSelected on selectUf', () => {
    spyOn(component.ufSelected, 'emit');
    component.selectUf('SP');
    expect(component.ufSelected.emit).toHaveBeenCalledWith('SP');
  });

  it('should render 27 UF paths', () => {
    const paths = fixture.nativeElement.querySelectorAll('path[data-uf]');
    expect(paths.length).toBe(27);
  });

  it('should emit ufSelected on path click', () => {
    spyOn(component.ufSelected, 'emit');
    const path = fixture.nativeElement.querySelector('path[data-uf="SP"]') as SVGPathElement;
    path.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(component.ufSelected.emit).toHaveBeenCalledWith('SP');
  });

  it('should emit ufSelected on Enter keydown', () => {
    spyOn(component.ufSelected, 'emit');
    const path = fixture.nativeElement.querySelector('path[data-uf="RJ"]') as SVGPathElement;
    path.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(component.ufSelected.emit).toHaveBeenCalledWith('RJ');
  });

  it('should emit ufSelected on Space keydown', () => {
    spyOn(component.ufSelected, 'emit');
    const path = fixture.nativeElement.querySelector('path[data-uf="SP"]') as SVGPathElement;
    path.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
    expect(component.ufSelected.emit).toHaveBeenCalledWith('SP');
  });

  it('level() maps counts to choropleth bands', () => {
    expect(component.level('XX')).toBe('level-0');
    expect(component.level('BA')).toBe('level-0');
    expect(component.level('RJ')).toBe('level-2');
    expect(component.level('SP')).toBe('level-3');
    component.ufCounts = { ...component.ufCounts, MG: 1, RS: 11 };
    expect(component.level('MG')).toBe('level-1');
    expect(component.level('RS')).toBe('level-4');
    component.ufCounts = { ...component.ufCounts, DF: -3 };
    expect(component.level('DF')).toBe('level-0'); // contagem negativa → level-0
  });

  it('should render accessible table fallback with 27 rows', () => {
    const rows = fixture.nativeElement.querySelectorAll('table tbody tr');
    expect(rows.length).toBe(27);
  });
});
