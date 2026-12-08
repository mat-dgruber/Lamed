import { Pipe, PipeTransform } from '@angular/core';

const DRIVE_HOSTS = new Set(['drive.google.com', 'drive.usercontent.google.com']);
const FILE_ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
const FILE_D_PATH_PATTERN = /^\/file\/d\/([a-zA-Z0-9_-]+)/;

export function extractGoogleDriveFileId(rawUrl: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  if (!DRIVE_HOSTS.has(parsed.hostname.toLowerCase())) {
    return null;
  }

  const pathMatch = FILE_D_PATH_PATTERN.exec(parsed.pathname);
  if (pathMatch?.[1] && FILE_ID_PATTERN.test(pathMatch[1])) {
    return pathMatch[1];
  }

  if (parsed.pathname === '/open' || parsed.pathname === '/uc' || parsed.pathname === '/thumbnail') {
    const idParam = parsed.searchParams.get('id')?.trim();
    if (idParam && FILE_ID_PATTERN.test(idParam)) {
      return idParam;
    }
  }

  return null;
}

@Pipe({
  name: 'googleDriveImage',
  standalone: true,
  pure: true,
})
export class GoogleDriveImagePipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    if (!value) {
      return '';
    }

    const trimmed = value.trim();
    if (!trimmed) {
      return '';
    }

    const fileId = extractGoogleDriveFileId(trimmed);
    return fileId ? `https://lh3.googleusercontent.com/d/${fileId}` : trimmed;
  }
}
