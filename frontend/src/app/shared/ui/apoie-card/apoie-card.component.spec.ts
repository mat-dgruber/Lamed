import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ApoieCardComponent } from './apoie-card.component';

describe('ApoieCardComponent', () => {
  it('renders the membership call to action linking to the YouTube channel join page in a new tab', async () => {
    // Arrange
    await TestBed.configureTestingModule({ imports: [ApoieCardComponent] }).compileComponents();
    const fixture = TestBed.createComponent(ApoieCardComponent);

    // Act
    fixture.detectChanges();

    // Assert
    const link = fixture.nativeElement.querySelector('a[href]') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe(
      'https://www.youtube.com/channel/UC2PYvVmcJBLt9ymvBpnXO9A/join',
    );
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(link.textContent).toContain('Seja Membro no YouTube');
  });

  it('exposes the card heading for assistive technology', async () => {
    // Arrange
    await TestBed.configureTestingModule({ imports: [ApoieCardComponent] }).compileComponents();
    const fixture = TestBed.createComponent(ApoieCardComponent);

    // Act
    fixture.detectChanges();

    // Assert
    const section = fixture.nativeElement.querySelector('section') as HTMLElement;
    expect(section.getAttribute('aria-labelledby')).toBe('apoie-card-heading');
    expect(section.querySelector('#apoie-card-heading')?.textContent).toContain(
      'Seja Membro do Nosso Canal',
    );
  });
});
