import { Directive, ElementRef, afterNextRender, inject, input } from '@angular/core';

@Directive({ selector: '[lmdReveal]', standalone: true })
export class RevealDirective {
  readonly lmdRevealIndex = input(0);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    afterNextRender(() => {
      const node = this.el.nativeElement;
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (typeof IntersectionObserver === 'undefined' || reduce) {
        return;
      }
      // SSR já pintou o conteúdo visível: esconder o que está na dobra causaria flash.
      if (node.getBoundingClientRect().top < window.innerHeight) {
        return;
      }
      node.style.setProperty('--reveal-i', String(Math.min(this.lmdRevealIndex(), 6)));
      node.classList.add('lmd-reveal');
      const io = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            node.classList.add('is-in');
            io.disconnect();
          }
        },
        { threshold: 0.15, rootMargin: '0px 0px -10% 0px' },
      );
      io.observe(node);
    });
  }
}
