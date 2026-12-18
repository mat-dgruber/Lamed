import { HttpParams } from '@angular/common/http';
import { environment } from '../../../environments/environment';

export type QueryParamValue = string | number | boolean | null | undefined;

export function getApiBaseUrl(): string {
  return environment.apiBaseUrl.replace(/\/+$/, '');
}

export function buildHttpParams(params?: object): HttpParams {
  let httpParams = new HttpParams();
  if (!params) {
    return httpParams;
  }

  for (const [key, value] of Object.entries(params as Record<string, QueryParamValue>)) {
    if (value !== undefined && value !== null && value !== '') {
      httpParams = httpParams.set(key, String(value));
    }
  }

  return httpParams;
}
