import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MapaBrasilComponent } from './mapa-brasil.component';

describe('MapaBrasilComponent', () => {
  let component: MapaBrasilComponent;
  let fixture: ComponentFixture<MapaBrasilComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [MapaBrasilComponent] }).compileComponents();
    fixture = TestBed.createComponent(MapaBrasilComponent);
    component = fixture.componentInstance;
    component.ufCounts = { SP: 10, RJ: 5 };
    fixture.detectChanges();
  });

  it('renders 27 UF paths and accessible table rows', () => {
    expect(fixture.nativeElement.querySelectorAll('path[data-uf]').length).toBe(27);
    expect(fixture.nativeElement.querySelectorAll('table tbody tr').length).toBe(27);
  });

  it('emits UF on click and keyboard activation', () => {
    spyOn(component.ufSelected, 'emit');
    const sp = fixture.nativeElement.querySelector('path[data-uf="SP"]') as SVGPathElement;
    sp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    sp.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
    expect(component.ufSelected.emit).toHaveBeenCalledTimes(2);
  });

  it('shows official name, count and accessible tooltip on focus', () => {
    const sp = fixture.nativeElement.querySelector('path[data-uf="SP"]') as SVGPathElement;
    sp.dispatchEvent(new FocusEvent('focus'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#map-tooltip').textContent).toContain('São Paulo (SP): 10 bases');
    expect(sp.getAttribute('aria-describedby')).toBe('map-tooltip');
  });

  it('selects the original UF on click after capture', () => {
    spyOn(component.ufSelected, 'emit');
    const viewport = fixture.nativeElement.querySelector('.map-viewport') as HTMLElement;
    const sp = fixture.nativeElement.querySelector('path[data-uf="SP"]') as SVGPathElement;
    spyOn(viewport, 'setPointerCapture');
    spyOn(viewport, 'hasPointerCapture').and.returnValue(true);
    spyOn(viewport, 'releasePointerCapture');

    component.onPointerDown({
      button: 0, pointerId: 1, pointerType: 'mouse', clientX: 10, clientY: 10, target: sp, currentTarget: viewport,
    } as unknown as PointerEvent);
    component.onPointerUp({ pointerId: 1, currentTarget: viewport } as unknown as PointerEvent);
    const pointerClick = new MouseEvent('click', { bubbles: true, detail: 1 });
    Object.defineProperty(pointerClick, 'pointerId', { value: 1 });
    viewport.dispatchEvent(pointerClick);

    expect(component.ufSelected.emit).toHaveBeenCalledOnceWith('SP');
    expect(viewport.releasePointerCapture).toHaveBeenCalledOnceWith(1);
  });


  it('ignores non-primary mouse buttons for map selection', () => {
    spyOn(component.ufSelected, 'emit');
    const viewport = fixture.nativeElement.querySelector('.map-viewport') as HTMLElement;
    const sp = fixture.nativeElement.querySelector('path[data-uf="SP"]') as SVGPathElement;
    spyOn(viewport, 'setPointerCapture');

    component.onPointerDown({
      button: 2, pointerId: 2, pointerType: 'mouse', clientX: 10, clientY: 10, target: sp, currentTarget: viewport,
    } as unknown as PointerEvent);
    component.onPointerUp({ pointerId: 2, currentTarget: viewport } as unknown as PointerEvent);

    expect(viewport.setPointerCapture).not.toHaveBeenCalled();
    expect(component.ufSelected.emit).not.toHaveBeenCalled();
  });

  it('preserves pointer click suppression through short-click selection', () => {
    spyOn(component.ufSelected, 'emit');
    const viewport = fixture.nativeElement.querySelector('.map-viewport') as HTMLElement;
    const sp = fixture.nativeElement.querySelector('path[data-uf="SP"]') as SVGPathElement;
    spyOn(viewport, 'setPointerCapture');
    spyOn(viewport, 'hasPointerCapture').and.returnValue(false);

    component.onPointerDown({
      button: 0, pointerId: 7, pointerType: 'mouse', clientX: 10, clientY: 10, target: sp, currentTarget: viewport,
    } as unknown as PointerEvent);
    component.onPointerUp({ pointerId: 7, currentTarget: viewport } as unknown as PointerEvent);
    const pointerClick = new MouseEvent('click', { bubbles: true, detail: 1 });
    sp.dispatchEvent(pointerClick);

    expect(component.ufSelected.emit).toHaveBeenCalledOnceWith('SP');
    expect(component['suppressedClickPointerId']).toBeNull();
  });

  it('selects a captured short click when its click has no associated pointer', () => {
    spyOn(component.ufSelected, 'emit');
    const viewport = fixture.nativeElement.querySelector('.map-viewport') as HTMLElement;
    const sp = fixture.nativeElement.querySelector('path[data-uf="SP"]') as SVGPathElement;
    spyOn(viewport, 'setPointerCapture');
    spyOn(viewport, 'hasPointerCapture').and.returnValue(false);

    component.onPointerDown({
      button: 0, pointerId: 8, pointerType: 'mouse', clientX: 10, clientY: 10, target: sp, currentTarget: viewport,
    } as unknown as PointerEvent);
    component.onPointerUp({ pointerId: 8, currentTarget: viewport } as unknown as PointerEvent);
    const pointerClick = new MouseEvent('click', { bubbles: true, detail: 1 });
    Object.defineProperty(pointerClick, 'pointerId', { value: -1 });
    viewport.dispatchEvent(pointerClick);

    expect(component.ufSelected.emit).toHaveBeenCalledOnceWith('SP');
    expect(component['suppressedClickPointerId']).toBeNull();
  });

  it('does not select after a drag and ignores a second pointer', () => {
    spyOn(component.ufSelected, 'emit');
    const viewport = fixture.nativeElement.querySelector('.map-viewport') as HTMLElement;
    const sp = fixture.nativeElement.querySelector('path[data-uf="SP"]') as SVGPathElement;
    spyOn(viewport, 'setPointerCapture');
    spyOn(viewport, 'hasPointerCapture').and.returnValue(false);
    component.scale = 2;
    component.offsetX = -100;

    component.onPointerDown({
      pointerId: 1, pointerType: 'mouse', clientX: 10, clientY: 10, target: sp, currentTarget: viewport,
    } as unknown as PointerEvent);
    component.onPointerDown({
      pointerId: 2, pointerType: 'mouse', clientX: 10, clientY: 10, target: sp, currentTarget: viewport,
    } as unknown as PointerEvent);
    component.onPointerMove({ pointerId: 1, clientX: 20, clientY: 10 } as PointerEvent);
    component.onPointerUp({ pointerId: 1, currentTarget: viewport } as unknown as PointerEvent);

    expect(component.ufSelected.emit).not.toHaveBeenCalled();
  });

  it('ignores unrelated clicks during drag suppression and clears stale state', () => {
    spyOn(component.ufSelected, 'emit');
    const viewport = fixture.nativeElement.querySelector('.map-viewport') as HTMLElement;
    spyOn(viewport, 'setPointerCapture');
    spyOn(viewport, 'hasPointerCapture').and.returnValue(false);
    const sp = fixture.nativeElement.querySelector('path[data-uf="SP"]') as SVGPathElement;

    component.onPointerDown({
      button: 0, pointerId: 1, pointerType: 'mouse', clientX: 10, clientY: 10, target: sp, currentTarget: viewport,
    } as unknown as PointerEvent);
    component.onPointerMove({ pointerId: 1, clientX: 20, clientY: 10 } as PointerEvent);
    component.onPointerUp({ pointerId: 1, currentTarget: viewport } as unknown as PointerEvent);

    const otherPointerClick = new MouseEvent('click', { bubbles: true, detail: 1 });
    Object.defineProperty(otherPointerClick, 'pointerId', { value: 2 });
    viewport.dispatchEvent(otherPointerClick);
    expect(otherPointerClick.defaultPrevented).toBeFalse();
    expect(component.ufSelected.emit).not.toHaveBeenCalled();
    expect(component['suppressedClickPointerId']).toBe(1);

    const ownPointerClick = new MouseEvent('click', { bubbles: true, detail: 1 });
    Object.defineProperty(ownPointerClick, 'pointerId', { value: 1 });
    viewport.dispatchEvent(ownPointerClick);
    expect(ownPointerClick.defaultPrevented).toBeFalse();
    expect(component['suppressedClickPointerId']).toBeNull();

    component.onPointerDown({
      button: 0, pointerId: 3, pointerType: 'mouse', clientX: 10, clientY: 10, target: sp, currentTarget: viewport,
    } as unknown as PointerEvent);
    component.onPointerMove({ pointerId: 3, clientX: 20, clientY: 10 } as PointerEvent);
    component.onPointerUp({ pointerId: 3, currentTarget: viewport } as unknown as PointerEvent);
    expect(component['suppressedClickPointerId']).toBe(3);
    component.onPointerDown({
      button: 0, pointerId: 4, pointerType: 'mouse', clientX: 10, clientY: 10, target: sp, currentTarget: viewport,
    } as unknown as PointerEvent);
    expect(component['suppressedClickPointerId']).toBeNull();
    component.onPointerCancel({ pointerId: 4 } as PointerEvent);
  });

  it('keeps the selected UF exposed as a pressed map control', () => {
    component.selectedUf = 'SP';
    fixture.detectChanges();
    const sp = fixture.nativeElement.querySelector('path[data-uf="SP"]') as SVGPathElement;
    expect(sp.getAttribute('role')).toBe('button');
    expect(sp.getAttribute('aria-pressed')).toBe('true');
    expect(sp.classList.contains('is-active')).toBeTrue();
  });


  it('maps counts to choropleth bands', () => {
    expect(component.level('XX')).toBe('level-0');
    expect(component.level('RJ')).toBe('level-2');
    expect(component.level('SP')).toBe('level-3');
    component.ufCounts = { MG: 1, RS: 11, DF: -3 };
    expect(component.level('MG')).toBe('level-1');
    expect(component.level('RS')).toBe('level-4');
    expect(component.level('DF')).toBe('level-0');
  });

  it('zooms within limits and resets camera', () => {
    component.zoom(1);
    expect(component.scale).toBe(1.2);
    for (let i = 0; i < 10; i++) component.zoom(1);
    expect(component.scale).toBe(2.6);
    for (let i = 0; i < 10; i++) component.zoom(-1);
    expect(component.scale).toBe(1);
    component.resetCamera();
    expect(component.scale).toBe(1);
  });

  it('prevents wheel default only when zoom can change', () => {
    const prevent = jasmine.createSpy('preventDefault');
    const event = new WheelEvent('wheel', { deltaY: -1, deltaMode: WheelEvent.DOM_DELTA_LINE, cancelable: true, ctrlKey: true });
    spyOn(event, 'preventDefault').and.callFake(prevent);
    component.onWheel(event);
    expect(prevent).toHaveBeenCalled();
    component.scale = 2.6;
    prevent.calls.reset();
    component.onWheel(event);
    expect(prevent).not.toHaveBeenCalled();
  });

  it('lets plain wheel scroll the page', () => {
    const event = new WheelEvent('wheel', { deltaY: -1, cancelable: true });
    component.onWheel(event);
    expect(event.defaultPrevented).toBeFalse();
    expect(component.scale).toBe(1);
  });

  it('supports directional pan and bounds', () => {
    component.scale = 2;
    component.offsetX = -100;
    component.offsetY = -100;
    component.pan('left');
    expect(component.offsetX).toBe(-60);
    component.pan('up');
    expect(component.offsetY).toBe(-60);
  });
});
