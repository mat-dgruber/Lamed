import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  input,
} from '@angular/core';

const MEMBERSHIP_URL = 'https://www.youtube.com/channel/UC2PYvVmcJBLt9ymvBpnXO9A/join';

@Component({
  selector: 'lmd-apoie-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  styles: `
    .lmd-apoie-card {
      background:
        radial-gradient(
          120% 90% at 100% 100%,
          color-mix(in srgb, var(--lamed-orange-bright) 22%, transparent),
          transparent 60%
        ),
        linear-gradient(160deg, var(--lamed-black), var(--lamed-ink-900));
      border: 1px solid color-mix(in srgb, var(--lamed-orange-bright) 20%, transparent);
    }

    .lmd-apoie-card--compact {
      padding: 1.25rem;
    }

    .lmd-apoie-card--compact h2 {
      margin-top: 0.75rem;
      font-size: 1.25rem;
    }

    .lmd-apoie-card--compact .lmd-apoie-cta {
      margin-top: 1rem;
    }

    @media (min-width: 640px) {
      .lmd-apoie-card--compact {
        padding: 1.5rem;
      }

      .lmd-apoie-card--compact .lmd-apoie-cta {
        width: auto;
        min-width: 16rem;
      }
    }

    .lmd-apoie-cta {
      background: linear-gradient(90deg, var(--lamed-amber-700), var(--lamed-orange-bright));
      color: var(--lamed-black);
      transition:
        filter 180ms cubic-bezier(0.22, 1, 0.36, 1),
        transform 160ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    @media (hover: hover) {
      .lmd-apoie-cta:hover {
        filter: brightness(1.06);
        transform: translateY(-1px);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .lmd-apoie-cta {
        transition-duration: 0.01ms;
      }

      .lmd-apoie-cta:hover {
        transform: none;
      }
    }
  `,
  template: `
    <section
      aria-labelledby="apoie-card-heading"
      class="lmd-apoie-card flex flex-col items-center rounded-[var(--card-radius)] p-6 text-center text-[var(--text-on-sculpt)] sm:p-8"
      [class.lmd-apoie-card--compact]="compact()"
    >
      <span
        class="inline-flex items-center gap-2 rounded-[var(--pill-radius)] border border-[var(--link-on-dark)] px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-[var(--link-on-dark)]"
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path
            d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7z"
          />
        </svg>
        Apoie o Lamed
      </span>

      <h2
        id="apoie-card-heading"
        class="mt-5 font-serif text-2xl font-extrabold leading-snug text-[var(--text-on-sculpt)] [text-wrap:balance]"
      >
        Seja Membro do Nosso Canal
      </h2>

      <p class="mt-3 max-w-[40ch] text-sm leading-relaxed [text-wrap:pretty] sm:text-base">
        Ajude-nos a continuar produzindo guias de estudo e vídeos semanais com uma pequena
        contribuição mensal no YouTube.
      </p>

      <a
        [href]="membershipUrl"
        target="_blank"
        rel="noopener noreferrer"
        class="lmd-apoie-cta mt-6 inline-flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-[var(--pill-radius)] px-6 text-sm font-extrabold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--link-on-dark)]"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          <path
            d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8zM9.6 15.6V8.4l6.3 3.6z"
          />
        </svg>
        Seja Membro no YouTube
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.4"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M7 17 17 7" />
          <path d="M8 7h9v9" />
        </svg>
      </a>
    </section>
  `,
})
export class ApoieCardComponent {
  readonly compact = input(false, { transform: booleanAttribute });
  readonly membershipUrl = MEMBERSHIP_URL;
}
