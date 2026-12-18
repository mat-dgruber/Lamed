import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { VideoFacadeComponent } from './video-facade.component';

describe('VideoFacadeComponent', () => {
  it('renders maxresdefault thumbnail without iframe, falls back to sddefault on error, and mounts youtube-nocookie iframe only on click', async () => {
    await TestBed.configureTestingModule({
      imports: [VideoFacadeComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(VideoFacadeComponent);
    const playSpy = vi.fn();
    fixture.componentInstance.played.subscribe(playSpy);
    fixture.componentRef.setInput('videoId', 'dQw4w9WgXcQ');
    fixture.componentRef.setInput('title', 'Lição 1 — Lamed');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('iframe')).toBeNull();
    const img = fixture.nativeElement.querySelector('img') as HTMLImageElement;
    expect(img.src).toContain('https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg');

    // Simulate 404 on maxresdefault
    img.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(img.src).toContain('https://i.ytimg.com/vi/dQw4w9WgXcQ/sddefault.jpg');

    // Click Play mounts youtube-nocookie iframe
    const playBtn = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    playBtn.click();
    fixture.detectChanges();

    const iframe = fixture.nativeElement.querySelector('iframe') as HTMLIFrameElement;
    expect(iframe).not.toBeNull();
    expect(iframe.src).toContain('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    expect(playSpy).toHaveBeenCalledWith('dQw4w9WgXcQ');

    // Invalid videoId is safely ignored
    const invalidFixture = TestBed.createComponent(VideoFacadeComponent);
    invalidFixture.componentRef.setInput('videoId', 'bad<script>');
    invalidFixture.componentRef.setInput('title', 'Inválido');
    invalidFixture.componentRef.setInput('autoplay', false);
    invalidFixture.detectChanges();
    invalidFixture.componentInstance.activate();
    expect(invalidFixture.componentInstance.activated()).toBe(false);
  });
});
