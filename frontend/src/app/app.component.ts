import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'lmd-root',
  standalone: true,
  imports: [RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a
      href="#main-content"
      class="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[1000] focus:rounded-full focus:bg-[var(--brand-action)] focus:px-5 focus:py-3 focus:font-bold focus:text-[var(--text-on-action)]"
    >
      Pular para o conteúdo principal
    </a>

    <div class="flex min-h-[100dvh] flex-col bg-[var(--bg-canvas)] text-[var(--text-body)]">
      <header
        class="sticky top-0 z-[100] border-b border-[var(--border-subtle)] bg-[var(--glass-bg)] px-4 py-3 backdrop-blur-md"
      >
        <nav aria-label="Navegação principal" class="mx-auto flex max-w-6xl items-center justify-between">
          <span class="font-bold tracking-tight text-[var(--text-primary)]">
            {{ brandName() }}
          </span>
        </nav>
      </header>

      <main id="main-content" tabindex="-1" class="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        <router-outlet />
      </main>

      <footer class="bg-[var(--bg-footer)] px-4 py-6 text-sm text-[var(--text-on-sculpt)]">
        <div class="mx-auto max-w-6xl">
          <p>{{ brandName() }} — Estudos Bíblicos</p>
        </div>
      </footer>
    </div>
  `,
})
export class AppComponent {
  readonly brandName = signal('Lamed');
}
