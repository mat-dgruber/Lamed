import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { LmdFormLayoutComponent } from './form-layout.component';

@Component({
  standalone: true,
  imports: [LmdFormLayoutComponent],
  template: `
    <lmd-form-layout [sections]="sections">
      <section id="dados">Conteúdo principal</section>
      <div aside>Painel de publicação</div>
      <div actions><button type="button">Salvar</button></div>
    </lmd-form-layout>
  `,
})
class HostComponent {
  readonly sections = [
    { id: 'dados', label: 'Dados editoriais' },
    { id: 'midia', label: 'Capa e mídia' },
  ];
}

const setup = async () => {
  await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
  const fixture = TestBed.createComponent(HostComponent);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement };
};

describe('LmdFormLayoutComponent', () => {
  it('projects main content, the aside panel and the actions bar', async () => {
    const { el } = await setup();

    expect(el.textContent).toContain('Conteúdo principal');
    expect(el.querySelector('aside')!.textContent).toContain('Painel de publicação');
    expect(el.textContent).toContain('Salvar');
  });

  it('renders one navigation link per section', async () => {
    const { el } = await setup();

    const links = el.querySelectorAll<HTMLAnchorElement>('nav a');
    expect(links.length).toBe(2);
    expect(links[0].getAttribute('href')).toBe('#dados');
    expect(links[1].textContent?.trim()).toBe('Capa e mídia');
  });

  it('marks the clicked section as current, prevents default hash navigation, and exposes the actions bar as a named region', async () => {
    const { fixture, el } = await setup();

    const link = el.querySelectorAll<HTMLAnchorElement>('nav a')[1];
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    link.dispatchEvent(event);
    fixture.detectChanges();

    expect(event.defaultPrevented).toBe(true);
    expect(link.getAttribute('aria-current')).toBe('true');
    const bar = el.querySelector('[role="region"]');
    expect(bar).not.toBeNull();
    expect(bar!.getAttribute('aria-label')).toBe('Ações do formulário');
  });
});
