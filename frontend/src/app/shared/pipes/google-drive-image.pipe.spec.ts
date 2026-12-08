import { describe, expect, it } from 'vitest';
import { GoogleDriveImagePipe } from './google-drive-image.pipe';

describe('GoogleDriveImagePipe', () => {
  const pipe = new GoogleDriveImagePipe();

  it('converts drive.google.com/open?id= links to lh3.googleusercontent.com', () => {
    expect(pipe.transform('https://drive.google.com/open?id=1AbCdEfGhIjKlMnOpQrStUvWxYz')).toBe(
      'https://lh3.googleusercontent.com/d/1AbCdEfGhIjKlMnOpQrStUvWxYz',
    );
  });

  it('converts drive.google.com/file/d/{id}/view links to lh3.googleusercontent.com', () => {
    expect(
      pipe.transform('https://drive.google.com/file/d/1XyZ_9876-AbCdEf/view?usp=sharing'),
    ).toBe('https://lh3.googleusercontent.com/d/1XyZ_9876-AbCdEf');
  });

  it('converts drive.google.com/uc?id= links regardless of parameter order', () => {
    expect(
      pipe.transform('https://drive.google.com/uc?export=view&id=1DriveFileId12345'),
    ).toBe('https://lh3.googleusercontent.com/d/1DriveFileId12345');
  });

  it('keeps non-Drive URLs (e.g., Firebase Storage WebP or local assets) intact', () => {
    const storageUrl =
      'https://firebasestorage.googleapis.com/v0/b/lamed-148.appspot.com/o/covers%2Fart1.webp?alt=media';
    expect(pipe.transform(storageUrl)).toBe(storageUrl);
    expect(pipe.transform('/assets/brand/lamed-logo.png')).toBe('/assets/brand/lamed-logo.png');
    expect(pipe.transform('https://example.com/open?id=12345')).toBe(
      'https://example.com/open?id=12345',
    );
  });

  it('returns empty string for null, undefined or whitespace', () => {
    expect(pipe.transform(null)).toBe('');
    expect(pipe.transform(undefined)).toBe('');
    expect(pipe.transform('   ')).toBe('');
  });

  it('converts thumbnail?id= links and keeps non-file Drive URLs or invalid strings intact', () => {
    expect(
      pipe.transform('https://drive.google.com/thumbnail?id=1ThumbId99&sz=w1200'),
    ).toBe('https://lh3.googleusercontent.com/d/1ThumbId99');
    expect(
      pipe.transform('https://drive.google.com/drive/folders/1FolderId99'),
    ).toBe('https://drive.google.com/drive/folders/1FolderId99');
    expect(pipe.transform('not a valid url')).toBe('not a valid url');
  });
});
