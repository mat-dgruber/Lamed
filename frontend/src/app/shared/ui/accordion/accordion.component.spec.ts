import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { AccordionComponent, AccordionItem } from './accordion.component';

describe('AccordionComponent', () => {
  it('toggles aria-expanded, supports single and allowMultiple modes', async () => {
    await TestBed.configureTestingModule({
      imports: [AccordionComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(AccordionComponent);
    const items: AccordionItem[] = [
      { id: 'q1', title: 'Os materiais são gratuitos?', content: 'Sim, 100% gratuitos.' },
      { id: 'q2', title: 'Posso usar na igreja?', content: 'Sim, com crédito ao Lamed.' },
    ];
    fixture.componentRef.setInput('items', items);
    fixture.detectChanges();

    const triggers = Array.from(
      fixture.nativeElement.querySelectorAll('button[aria-expanded]'),
    ) as HTMLButtonElement[];
    expect(triggers.length).toBe(2);

    const controlsId = triggers[0].getAttribute('aria-controls')!;
    const panel = fixture.nativeElement.querySelector(`#${controlsId}`) as HTMLElement;
    expect(panel.hidden).toBe(true);

    triggers[0].click();
    fixture.detectChanges();
    expect(triggers[0].getAttribute('aria-expanded')).toBe('true');
    expect(panel.hidden).toBe(false);

    triggers[1].click();
    fixture.detectChanges();
    expect(triggers[0].getAttribute('aria-expanded')).toBe('false');
    expect(triggers[1].getAttribute('aria-expanded')).toBe('true');

    // allowMultiple preserves previous and allows collapsing
    fixture.componentRef.setInput('allowMultiple', true);
    triggers[0].click();
    fixture.detectChanges();
    expect(triggers[0].getAttribute('aria-expanded')).toBe('true');
    expect(triggers[1].getAttribute('aria-expanded')).toBe('true');

    triggers[0].click();
    fixture.detectChanges();
    expect(triggers[0].getAttribute('aria-expanded')).toBe('false');
  });
});
