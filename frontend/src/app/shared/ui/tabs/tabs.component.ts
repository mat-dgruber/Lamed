import {
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChildren,
  effect,
  ElementRef,
  input,
  model,
  output,
  signal,
  viewChildren,
} from '@angular/core';

export interface TabItem {
  id: string;
  label: string;
  disabled?: boolean;
  badge?: string | number;
}

@Component({
  selector: 'lmd-tab-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      role="tabpanel"
      [id]="'panel-' + id()"
      [attr.aria-labelledby]="'tab-' + id()"
      [hidden]="!isActive()"
      tabindex="0"
      class="pt-4 focus-visible:outline-none"
    >
      <ng-content />
    </div>
  `,
})
export class TabPanelComponent {
  readonly id = input.required<string>();
  readonly label = input.required<string>();
  readonly disabled = input<boolean>(false);
  readonly badge = input<string | number | undefined>(undefined);

  private readonly activeId = signal('');

  setActiveId(active: string): void {
    this.activeId.set(active);
  }

  isActive(): boolean {
    return this.activeId() === this.id();
  }
}

@Component({
  selector: 'lmd-tabs',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div>
      <div
        role="tablist"
        [attr.aria-label]="ariaLabel()"
        class="flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-2"
      >
        @for (tab of resolvedTabs(); track tab.id; let i = $index) {
          <button
            #tabBtn
            type="button"
            role="tab"
            [id]="'tab-' + tab.id"
            [disabled]="!!tab.disabled"
            [attr.aria-selected]="currentTabId() === tab.id"
            [attr.aria-controls]="'panel-' + tab.id"
            [attr.tabindex]="currentTabId() === tab.id ? 0 : -1"
            (click)="selectTab(tab.id)"
            (keydown)="onTabKeydown($event, i)"
            class="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--pill-radius)] px-4 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-45"
            [class.bg-[var(--brand-action)]]="currentTabId() === tab.id"
            [class.text-[var(--text-on-action)]]="currentTabId() === tab.id"
            [class.bg-[var(--bg-surface)]]="currentTabId() !== tab.id"
            [class.text-[var(--text-primary)]]="currentTabId() !== tab.id"
          >
            <span>{{ tab.label }}</span>
            @if (tab.badge !== undefined) {
              <span class="tabular-nums rounded-full bg-[var(--bg-surface-warm)] px-2 py-0.5 text-xs text-[var(--text-primary)]">
                {{ tab.badge }}
              </span>
            }
          </button>
        }
      </div>

      <ng-content />
    </div>
  `,
})
export class TabsComponent {
  readonly tabs = input<TabItem[]>([]);
  readonly activeTab = model<string>('');
  readonly ariaLabel = input<string>('Seções');
  readonly tabChange = output<string>();

  private readonly panels = contentChildren(TabPanelComponent);
  private readonly tabButtons = viewChildren<ElementRef<HTMLButtonElement>>('tabBtn');

  readonly resolvedTabs = computed<TabItem[]>(() => {
    const explicit = this.tabs();
    if (explicit.length > 0) {
      return explicit;
    }
    return this.panels().map((panel) => ({
      id: panel.id(),
      label: panel.label(),
      disabled: panel.disabled(),
      badge: panel.badge(),
    }));
  });

  readonly currentTabId = computed<string>(() => {
    const active = this.activeTab();
    const list = this.resolvedTabs();
    if (active && list.some((t) => t.id === active)) {
      return active;
    }
    return list.find((t) => !t.disabled)?.id ?? '';
  });

  constructor() {
    effect(() => {
      const current = this.currentTabId();
      for (const panel of this.panels()) {
        panel.setActiveId(current);
      }
    });
  }

  selectTab(id: string): void {
    const target = this.resolvedTabs().find((t) => t.id === id);
    if (!target || target.disabled) {
      return;
    }
    this.activeTab.set(id);
    this.tabChange.emit(id);
  }

  onTabKeydown(event: KeyboardEvent, index: number): void {
    const list = this.resolvedTabs();
    if (list.length === 0) {
      return;
    }

    let nextIndex = index;
    if (event.key === 'ArrowRight') {
      nextIndex = this.findNextEnabledIndex(list, index, 1);
    } else if (event.key === 'ArrowLeft') {
      nextIndex = this.findNextEnabledIndex(list, index, -1);
    } else if (event.key === 'Home') {
      nextIndex = list.findIndex((t) => !t.disabled);
    } else if (event.key === 'End') {
      nextIndex = this.findLastEnabledIndex(list);
    } else {
      return;
    }

    if (nextIndex >= 0 && nextIndex < list.length) {
      event.preventDefault();
      const targetTab = list[nextIndex];
      this.selectTab(targetTab.id);
      const btn = this.tabButtons()[nextIndex]?.nativeElement;
      btn?.focus();
    }
  }

  private findNextEnabledIndex(list: TabItem[], start: number, step: 1 | -1): number {
    const len = list.length;
    for (let offset = 1; offset <= len; offset++) {
      const candidate = (start + offset * step + len) % len;
      if (!list[candidate].disabled) {
        return candidate;
      }
    }
    return start;
  }

  private findLastEnabledIndex(list: TabItem[]): number {
    for (let i = list.length - 1; i >= 0; i--) {
      if (!list[i].disabled) {
        return i;
      }
    }
    return -1;
  }
}
