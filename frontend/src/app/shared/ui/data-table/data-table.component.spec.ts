import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { describe, expect, it } from 'vitest';
import { DataColumn, LmdDataTableComponent } from './data-table.component';
import {
  LmdBulkDirective,
  LmdCardTitleDirective,
  LmdCellDirective,
  LmdGroupHeaderDirective,
  LmdRowActionsDirective,
} from './data-table.directives';

interface Row {
  readonly id: string;
  readonly title: string;
  readonly views: number | null;
  readonly group?: string;
}

const makeRows = (n: number, group?: (i: number) => string): Row[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `r${i + 1}`,
    title: `Artigo ${String(i + 1).padStart(2, '0')}`,
    views: i + 1,
    group: group ? group(i) : undefined,
  }));

@Component({
  standalone: true,
  imports: [
    LmdDataTableComponent,
    LmdCellDirective,
    LmdRowActionsDirective,
    LmdBulkDirective,
    LmdCardTitleDirective,
    LmdGroupHeaderDirective,
  ],
  template: `
    <lmd-data-table
      [rows]="rows"
      [columns]="columns"
      [rowId]="rowId"
      [selectable]="selectable"
      [selectableRow]="selectableRow"
      [scrollable]="scrollable"
      [resetKey]="resetKey"
      [groupBy]="groupBy"
      [state]="state"
    >
      <ng-template lmdCell="title" let-row>{{ row.title }}</ng-template>
      <ng-template lmdRowActions let-row>
        <button type="button" [attr.data-edit]="row.id">Editar</button>
      </ng-template>
      <ng-template lmdBulk let-ids>
        <button type="button" data-bulk>Publicar {{ ids.length }}</button>
      </ng-template>
      <ng-template lmdCardTitle let-row>{{ row.title }}</ng-template>
      <ng-template lmdGroupHeader let-label>{{ label }}</ng-template>
    </lmd-data-table>
  `,
})
class HostComponent {
  rows: Row[] = makeRows(25);
  state: 'success' | 'loading' | 'error' | 'empty' = 'success';
  selectable = false;
  selectableRow: ((row: Row) => boolean) | null = null;
  scrollable = true;
  resetKey: unknown = 'filtro-a';
  groupBy: ((row: Row) => string | null) | null = null;
  readonly rowId = (row: Row) => row.id;
  readonly columns: DataColumn<Row>[] = [
    { id: 'title', header: 'Título', sortable: true, value: (r) => r.title },
    { id: 'views', header: 'Visualizações', sortable: true, align: 'end', value: (r) => r.views },
  ];
}

const setup = async (host: Partial<HostComponent> = {}) => {
  await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
  const fixture = TestBed.createComponent(HostComponent);
  Object.assign(fixture.componentInstance, host);
  fixture.detectChanges();
  const table = fixture.debugElement.query(By.directive(LmdDataTableComponent))
    .componentInstance as LmdDataTableComponent<Row>;
  return { fixture, el: fixture.nativeElement as HTMLElement, table };
};

const dataRows = (el: HTMLElement) => el.querySelectorAll('tbody tr[data-row-kind="row"]');
const footerText = (el: HTMLElement) =>
  el.querySelector('[data-part="footer"]')?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const nextButton = (el: HTMLElement) =>
  el.querySelector<HTMLButtonElement>('button[aria-label="Próxima página"]')!;

describe('LmdDataTableComponent', () => {
  it('keeps the table in its own vertical scroll box so the sticky header engages', async () => {
    const { el } = await setup();

    const scroller = el.querySelector<HTMLElement>('[data-part="table-scroll"]');
    expect(scroller).not.toBeNull();
    expect(scroller!.className).toContain('overflow-auto');
    expect(scroller!.className).toContain('max-h-[70vh]');
  });

  it('renders one data row per item up to pageSize and shows the range', async () => {
    const { el } = await setup();

    expect(dataRows(el).length).toBe(20);
    expect(footerText(el)).toContain('1–20 de 25');
  });

  it('shows the empty state and no footer for zero rows', async () => {
    const { el } = await setup({ rows: [] });

    expect(el.querySelector('[data-part="footer"]')).toBeNull();
    expect(dataRows(el).length).toBe(0);
    expect(el.textContent).not.toContain('1–0');
  });

  it('shows exactly pageSize rows without an extra page', async () => {
    const { el } = await setup({ rows: makeRows(20) });

    expect(dataRows(el).length).toBe(20);
    expect(footerText(el)).toContain('1–20 de 20');
    expect(nextButton(el).disabled).toBe(true);
  });

  it('sorts ascending then descending on header click and exposes aria-sort', async () => {
    const { fixture, el } = await setup({ rows: makeRows(3) });
    const header = () => el.querySelector<HTMLButtonElement>('th[data-col="views"] button')!;
    const th = () => el.querySelector('th[data-col="views"]')!;

    expect(th().getAttribute('aria-sort')).toBe('none');
    header().click();
    fixture.detectChanges();
    expect(th().getAttribute('aria-sort')).toBe('ascending');
    header().click();
    fixture.detectChanges();
    expect(th().getAttribute('aria-sort')).toBe('descending');
    expect(dataRows(el)[0].querySelector('td')!.textContent?.trim()).toBe('Artigo 03');
  });

  it('keeps nulls last in both directions', async () => {
    const rows: Row[] = [
      { id: 'a', title: 'A', views: null },
      { id: 'b', title: 'B', views: 5 },
      { id: 'c', title: 'C', views: 1 },
    ];
    const { fixture, el } = await setup({ rows });
    const header = el.querySelector<HTMLButtonElement>('th[data-col="views"] button')!;

    header.click();
    fixture.detectChanges();
    expect(dataRows(el)[0].querySelector('td')!.textContent?.trim()).toBe('C');
    expect(dataRows(el)[2].textContent).toContain('A');

    header.click();
    fixture.detectChanges();
    expect(dataRows(el)[0].querySelector('td')!.textContent?.trim()).toBe('B');
    expect(dataRows(el)[2].textContent).toContain('A');
  });

  it('goes back to page 1 only when resetKey changes, not when rows change', async () => {
    const { fixture, el } = await setup();
    nextButton(el).click();
    fixture.detectChanges();
    expect(footerText(el)).toContain('21–25 de 25');

    fixture.componentInstance.rows = [...fixture.componentInstance.rows];
    fixture.detectChanges();
    expect(footerText(el)).toContain('21–25 de 25');

    fixture.componentInstance.resetKey = 'filtro-b';
    fixture.detectChanges();
    expect(footerText(el)).toContain('1–20 de 25');
  });

  it('clamps to the last page when rows shrink', async () => {
    const { fixture, el } = await setup();
    nextButton(el).click();
    fixture.detectChanges();

    fixture.componentInstance.rows = makeRows(12);
    fixture.detectChanges();

    expect(footerText(el)).toContain('1–12 de 12');
  });

  it('keeps selection across page changes and drops ids that no longer exist', async () => {
    const { fixture, el, table } = await setup({ selectable: true });
    el.querySelector<HTMLInputElement>('tbody input[type="checkbox"]')!.click();
    fixture.detectChanges();
    nextButton(el).click();
    fixture.detectChanges();
    expect(table.selectedIds()).toContain('r1');

    fixture.componentInstance.rows = fixture.componentInstance.rows.filter((r) => r.id !== 'r1');
    fixture.detectChanges();

    expect(table.selectedIds()).not.toContain('r1');
  });

  it('select all selects only the visible page and the bulk bar shows the count', async () => {
    const { fixture, el, table } = await setup({ selectable: true });
    el.querySelector<HTMLInputElement>('thead input[type="checkbox"]')!.click();
    fixture.detectChanges();

    expect(table.selectedIds().length).toBe(20);
    const bulk = el.querySelector('[data-part="bulk"]');
    expect(bulk).not.toBeNull();
    expect(bulk!.textContent).toContain('Publicar 20');
  });

  it('hides the bulk bar when nothing is selected', async () => {
    const { el } = await setup({ selectable: true });

    expect(el.querySelector('[data-part="bulk"]')).toBeNull();
  });

  it('projects lmdCell and lmdRowActions templates into rows', async () => {
    const { el } = await setup({ rows: makeRows(2) });

    expect(dataRows(el)[0].querySelector('td')!.textContent).toContain('Artigo 01');
    expect(el.querySelector('[data-edit="r1"]')).not.toBeNull();
  });

  it('exposes labelled checkboxes and aria-sort on sortable headers', async () => {
    const { el } = await setup({ selectable: true });

    const rowBox = el.querySelector<HTMLInputElement>('tbody input[type="checkbox"]')!;
    expect(rowBox.getAttribute('aria-label')).toBeTruthy();
    expect(el.querySelector('th[data-col="views"]')!.getAttribute('aria-sort')).toBe('none');
  });

  it('renders cards below md with the card title template', async () => {
    const { el } = await setup({ rows: makeRows(2) });

    const cards = el.querySelector('[data-part="cards"]');
    expect(cards).not.toBeNull();
    expect(cards!.querySelectorAll('li').length).toBe(2);
    expect(cards!.querySelector('li')!.textContent).toContain('Artigo 01');
  });

  it('groups rows with headers that do not count toward pagination', async () => {
    const { el } = await setup({
      rows: makeRows(25, (i) => (i < 8 ? 'Semana 1' : i < 16 ? 'Semana 2' : 'Semana 3')),
      groupBy: (r: Row) => r.group ?? null,
    });

    expect(footerText(el)).toContain('1–20 de 25');
    expect(el.querySelectorAll('tr[data-row-kind="group"]').length).toBeGreaterThanOrEqual(2);
  });

  it('keeps long titles inside the row with wrapping classes', async () => {
    const long = 'Título muito longo 🙂 '.repeat(20);
    const { el } = await setup({ rows: [{ id: 'x', title: long, views: 1 }] });

    const cell = dataRows(el)[0].querySelector('td')!;
    expect(cell.className).toMatch(/break-words/);
    expect(cell.className).toMatch(/min-w-0/);
  });

  it('does not duplicate primary column in mobile card dl and supports selection & group headers', async () => {
    const { fixture, el, table } = await setup({
      rows: makeRows(2, () => 'Grupo A'),
      selectable: true,
      groupBy: (r: Row) => r.group ?? null,
    });

    const cards = el.querySelector('[data-part="cards"]')!;
    expect(cards.querySelectorAll('li[data-row-kind="group"]').length).toBe(1);
    const firstCard = cards.querySelector('li[data-row-kind="row"]')!;
    const dtTexts = Array.from(firstCard.querySelectorAll('dt')).map((dt) => dt.textContent?.trim());
    expect(dtTexts).toEqual(['Visualizações']);

    const mobileCheckbox = firstCard.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    expect(mobileCheckbox).not.toBeNull();
    mobileCheckbox.click();
    fixture.detectChanges();
    expect(table.selectedIds()).toContain('r1');
  });

  it('respects selectableRow predicate and scrollable=false', async () => {
    const { el, table } = await setup({
      rows: makeRows(2),
      selectable: true,
      selectableRow: (r: Row) => r.id === 'r2',
      scrollable: false,
    });

    const scroller = el.querySelector<HTMLElement>('[data-part="table-scroll"]')!;
    expect(scroller.className).not.toContain('overflow-auto');
    expect(el.querySelectorAll('tbody input[type="checkbox"]').length).toBe(1);
    table.toggleVisible(true);
    expect(table.selectedIds()).toEqual(['r2']);
  });
});
