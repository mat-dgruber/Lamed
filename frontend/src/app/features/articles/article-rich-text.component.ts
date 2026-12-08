import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { BibleReference } from '../../shared/utils/bible-reference.utils';
import { parseSafeRichText, RichTextNode } from './article-content.utils';

@Component({
  selector: 'lmd-article-rich-text',
  standalone: true,
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }

    .lmd-prose {
      max-width: 65ch;
      line-height: 1.7;
      color: var(--text-body);
    }

    .lmd-prose :is(p, ul, ol, blockquote, pre, figure, table) {
      margin-top: 1.15em;
      margin-bottom: 1.15em;
    }

    .lmd-prose :is(h1, h2, h3, h4, h5, h6) {
      color: var(--text-primary);
      font-weight: 800;
      line-height: 1.25;
      margin-top: 1.65em;
      margin-bottom: 0.65em;
    }

    .lmd-prose h2 {
      font-size: 1.45em;
    }

    .lmd-prose h3 {
      font-size: 1.2em;
    }

    .lmd-prose blockquote {
      border-left: 4px solid var(--lamed-amber-500, #f8941b);
      background-color: var(--bg-surface-warm);
      padding: 0.9rem 1.25rem;
      border-radius: 0 1rem 1rem 0;
      color: var(--text-primary);
      font-style: italic;
    }

    .lmd-prose ul {
      list-style: disc;
      padding-left: 1.5rem;
    }

    .lmd-prose ol {
      list-style: decimal;
      padding-left: 1.5rem;
    }

    .lmd-prose li + li {
      margin-top: 0.4em;
    }

    .lmd-prose a {
      color: var(--brand-accent);
      font-weight: 700;
      text-decoration: underline;
      text-underline-offset: 3px;
    }

    .lmd-prose code {
      font-family: var(--font-mono);
      font-size: 0.9em;
      background-color: var(--bg-surface-warm);
      padding: 0.15em 0.4em;
      border-radius: 0.35rem;
    }

    .lmd-prose pre {
      font-family: var(--font-mono);
      background-color: var(--bg-surface-warm);
      padding: 1rem;
      border-radius: 0.75rem;
      overflow-x: auto;
    }

    .lmd-prose pre code {
      background: transparent;
      padding: 0;
    }

    .lmd-prose img {
      max-width: 100%;
      height: auto;
      border-radius: 1rem;
    }

    .lmd-prose hr {
      border: 0;
      border-top: 1px solid var(--border-subtle);
      margin: 2rem 0;
    }

    .lmd-prose table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.95em;
    }

    .lmd-prose th,
    .lmd-prose td {
      border: 1px solid var(--border-subtle);
      padding: 0.5rem 0.75rem;
      text-align: left;
    }

    .lmd-prose th {
      background-color: var(--bg-surface-warm);
      color: var(--text-primary);
      font-weight: 700;
    }

    .lmd-bible-ref-btn {
      display: inline;
      padding: 0.05em 0.35em;
      margin: 0 0.05em;
      border-radius: 0.4rem;
      border: 1px solid var(--border-subtle);
      background-color: var(--bg-surface-warm);
      color: var(--brand-accent);
      font: inherit;
      font-weight: 700;
      text-decoration: underline;
      text-decoration-style: dotted;
      text-underline-offset: 3px;
      cursor: pointer;
      transition: background-color 150ms ease, border-color 150ms ease;
    }

    .lmd-bible-ref-btn:hover {
      background-color: var(--brand-action);
      color: var(--text-on-action);
      border-color: var(--brand-action);
    }

    @media (prefers-reduced-motion: reduce) {
      .lmd-bible-ref-btn {
        transition-duration: 0.01ms;
      }
    }
  `,
  template: `
    <ng-template #renderNodes let-nodes="nodes">
      @for (node of nodes; track $index) {
        @if (node.kind === 'text') {
          {{ node.text }}
        } @else if (node.kind === 'bible-ref') {
          <button
            type="button"
            class="lmd-bible-ref-btn"
            [attr.aria-label]="'Abrir referência bíblica ' + node.text"
            (click)="bibleReferenceClick.emit(node.reference)"
          >
            {{ node.text }}
          </button>
        } @else {
          @switch (node.tag) {
            @case ('p') {
              <p [attr.lang]="node.attrs.lang ?? null" [attr.dir]="node.attrs.dir ?? null">
                <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
              </p>
            }
            @case ('br') {
              <br />
            }
            @case ('hr') {
              <hr />
            }
            @case ('h1') {
              <h2 [attr.lang]="node.attrs.lang ?? null" [attr.dir]="node.attrs.dir ?? null">
                <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
              </h2>
            }
            @case ('h2') {
              <h2 [attr.lang]="node.attrs.lang ?? null" [attr.dir]="node.attrs.dir ?? null">
                <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
              </h2>
            }
            @case ('h3') {
              <h3 [attr.lang]="node.attrs.lang ?? null" [attr.dir]="node.attrs.dir ?? null">
                <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
              </h3>
            }
            @case ('h4') {
              <h4 [attr.lang]="node.attrs.lang ?? null" [attr.dir]="node.attrs.dir ?? null">
                <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
              </h4>
            }
            @case ('h5') {
              <h5 [attr.lang]="node.attrs.lang ?? null" [attr.dir]="node.attrs.dir ?? null">
                <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
              </h5>
            }
            @case ('h6') {
              <h6 [attr.lang]="node.attrs.lang ?? null" [attr.dir]="node.attrs.dir ?? null">
                <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
              </h6>
            }
            @case ('blockquote') {
              <blockquote [attr.lang]="node.attrs.lang ?? null" [attr.dir]="node.attrs.dir ?? null">
                <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
              </blockquote>
            }
            @case ('ul') {
              <ul>
                <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
              </ul>
            }
            @case ('ol') {
              <ol>
                <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
              </ol>
            }
            @case ('li') {
              <li [attr.lang]="node.attrs.lang ?? null" [attr.dir]="node.attrs.dir ?? null">
                <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
              </li>
            }
            @case ('strong') {
              <strong>
                <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
              </strong>
            }
            @case ('b') {
              <strong>
                <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
              </strong>
            }
            @case ('em') {
              <em>
                <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
              </em>
            }
            @case ('i') {
              <em>
                <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
              </em>
            }
            @case ('u') {
              <u>
                <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
              </u>
            }
            @case ('s') {
              <s>
                <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
              </s>
            }
            @case ('code') {
              <code>
                <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
              </code>
            }
            @case ('pre') {
              <pre><ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" /></pre>
            }
            @case ('span') {
              <span
                [attr.lang]="node.attrs.lang ?? null"
                [attr.dir]="node.attrs.dir ?? null"
                [attr.title]="node.attrs.title ?? null"
              >
                <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
              </span>
            }
            @case ('div') {
              <div [attr.lang]="node.attrs.lang ?? null" [attr.dir]="node.attrs.dir ?? null">
                <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
              </div>
            }
            @case ('a') {
              @if (node.attrs.href) {
                <a
                  [href]="node.attrs.href"
                  [attr.target]="node.attrs.target ?? null"
                  [attr.rel]="node.attrs.rel ?? null"
                  [attr.title]="node.attrs.title ?? null"
                >
                  <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
                </a>
              } @else {
                <span>
                  <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
                </span>
              }
            }
            @case ('img') {
              @if (node.attrs.src) {
                <img
                  [src]="node.attrs.src"
                  [alt]="node.attrs.alt ?? ''"
                  [attr.title]="node.attrs.title ?? null"
                  loading="lazy"
                  decoding="async"
                />
              }
            }
            @case ('sup') {
              <sup>
                <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
              </sup>
            }
            @case ('sub') {
              <sub>
                <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
              </sub>
            }
            @case ('mark') {
              <mark>
                <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
              </mark>
            }
            @case ('figure') {
              <figure>
                <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
              </figure>
            }
            @case ('figcaption') {
              <figcaption>
                <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
              </figcaption>
            }
            @case ('table') {
              <table>
                <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
              </table>
            }
            @case ('thead') {
              <thead>
                <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
              </thead>
            }
            @case ('tbody') {
              <tbody>
                <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
              </tbody>
            }
            @case ('tr') {
              <tr>
                <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
              </tr>
            }
            @case ('th') {
              <th>
                <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
              </th>
            }
            @case ('td') {
              <td>
                <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: node.children }" />
              </td>
            }
          }
        }
      }
    </ng-template>

    <div class="lmd-prose" [style.font-size.rem]="fontSizeRem()">
      <ng-container *ngTemplateOutlet="renderNodes; context: { nodes: parsedNodes() }" />
    </div>
  `,
})
export class ArticleRichTextComponent {
  readonly content = input<string>('');
  readonly fontSizeRem = input<number>(1.0625);

  readonly bibleReferenceClick = output<BibleReference>();

  readonly parsedNodes = computed<RichTextNode[]>(() => parseSafeRichText(this.content()));
}
