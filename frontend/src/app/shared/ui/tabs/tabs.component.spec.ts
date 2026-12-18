import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { TabPanelComponent, TabsComponent } from './tabs.component';

@Component({
  standalone: true,
  imports: [TabsComponent, TabPanelComponent],
  template: `
    <lmd-tabs [(activeTab)]="active">
      <lmd-tab-panel id="aulas" label="Aulas Completas" [badge]="12">Conteúdo Aulas</lmd-tab-panel>
      <lmd-tab-panel id="shorts" label="Shorts">Conteúdo Shorts</lmd-tab-panel>
      <lmd-tab-panel id="disabled" label="Desabilitado" [disabled]="true">Oculto</lmd-tab-panel>
    </lmd-tabs>
  `,
})
class HostComponent {
  readonly active = signal('aulas');
}

describe('TabsComponent', () => {
  it('implements ARIA tablist/tab/tabpanel and supports ArrowLeft/ArrowRight/Home/End navigation', async () => {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();

    const tablist = fixture.nativeElement.querySelector('[role="tablist"]') as HTMLElement;
    const tabs = Array.from(
      fixture.nativeElement.querySelectorAll('[role="tab"]'),
    ) as HTMLButtonElement[];
    const panels = Array.from(
      fixture.nativeElement.querySelectorAll('[role="tabpanel"]'),
    ) as HTMLElement[];

    expect(tablist).not.toBeNull();
    expect(tabs.length).toBe(3);
    expect(panels.length).toBe(3);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(panels[0].hidden).toBe(false);
    expect(panels[1].hidden).toBe(true);

    tabs[0].focus();
    tabs[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.active()).toBe('shorts');

    tabs[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.active()).toBe('shorts');

    tabs[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.active()).toBe('aulas');

    tabs[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.active()).toBe('shorts');
  });
});
