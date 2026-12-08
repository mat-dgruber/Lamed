import {
  BundleResource,
  BundleResourceType,
  BundleSummary,
} from '../../core/services/bundle.service';
import { GoogleDriveImagePipe } from '../../shared/pipes/google-drive-image.pipe';

export interface ResourceTypeOption {
  readonly value: BundleResourceType;
  readonly label: string;
}

export interface QuarterOption {
  readonly key: string;
  readonly year: number;
  readonly quarter: number;
  readonly label: string;
}

export const RESOURCE_TYPE_OPTIONS: readonly ResourceTypeOption[] = [
  { value: 'pdf', label: 'PDF' },
  { value: 'slides', label: 'Slides' },
  { value: 'infografico', label: 'Infográfico' },
  { value: 'audio', label: 'Áudio' },
  { value: 'video', label: 'Vídeo' },
  { value: 'mapa_mental', label: 'Mapa Mental' },
  { value: 'guia', label: 'Guia' },
];

const RESOURCE_LABEL_MAP = new Map<string, string>(
  RESOURCE_TYPE_OPTIONS.map((item) => [item.value, item.label]),
);

const DEFAULT_QUARTERS: ReadonlyArray<{ year: number; quarter: number }> = [
  { year: 2026, quarter: 4 },
  { year: 2026, quarter: 3 },
  { year: 2026, quarter: 2 },
  { year: 2026, quarter: 1 },
  { year: 2025, quarter: 4 },
  { year: 2025, quarter: 3 },
  { year: 2025, quarter: 2 },
  { year: 2025, quarter: 1 },
];

const drivePipe = new GoogleDriveImagePipe();

export function getResourceTypeLabel(type: string): string {
  return RESOURCE_LABEL_MAP.get(type) ?? type.replace(/[_-]+/g, ' ').toUpperCase();
}

export function formatBundleDate(isoDate: string | null | undefined): string {
  if (!isoDate) {
    return '';
  }
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(parsed);
}

export function formatBundleEyebrow(
  bundle: Pick<BundleSummary, 'lesson_key' | 'year' | 'quarter' | 'week_number'>,
): string {
  if (bundle.lesson_key) {
    return bundle.lesson_key;
  }
  const parts: string[] = [];
  if (bundle.year) {
    parts.push(String(bundle.year));
  }
  if (bundle.quarter) {
    parts.push(`${bundle.quarter}º Tri`);
  }
  if (bundle.week_number) {
    parts.push(`Semana ${String(bundle.week_number).padStart(2, '0')}`);
  }
  return parts.join(' • ') || 'Kit da Aula';
}

export function resolveBundleThumbnail(
  thumbnailUrl: string | null | undefined,
  videoId?: string | null,
): string {
  const transformed = drivePipe.transform(thumbnailUrl);
  if (transformed) {
    return transformed;
  }
  if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId.trim())) {
    return `https://i.ytimg.com/vi/${videoId.trim()}/maxresdefault.jpg`;
  }
  return '';
}

export function resolveResourcePreview(resource: BundleResource): string {
  const preview = resource.preview_url?.trim();
  if (preview) {
    return drivePipe.transform(preview);
  }
  return drivePipe.transform(resource.url);
}

export function buildQuarterOptions(items: readonly BundleSummary[]): readonly QuarterOption[] {
  const map = new Map<string, QuarterOption>();
  const addEntry = (year: number, quarter: number) => {
    const key = `${year}-${quarter}`;
    if (!map.has(key)) {
      map.set(key, {
        key,
        year,
        quarter,
        label: `${year} - ${quarter}º Tri`,
      });
    }
  };

  for (const entry of DEFAULT_QUARTERS) {
    addEntry(entry.year, entry.quarter);
  }

  for (const item of items) {
    if (item.year && item.quarter) {
      addEntry(item.year, item.quarter);
    }
  }

  return Array.from(map.values()).sort((a, b) =>
    a.year !== b.year ? b.year - a.year : b.quarter - a.quarter,
  );
}
