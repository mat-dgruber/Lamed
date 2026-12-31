import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { buildHttpParams, getApiBaseUrl } from './api.utils';
import type { Vertical } from '../models/vertical.model';

export interface BibleBookInfo {
  readonly name: string;
  readonly abbr: string;
  readonly chapters: number;
  readonly testament?: 'AT' | 'NT';
}

export interface BibleBooksResponse {
  readonly books: readonly BibleBookInfo[];
}

export interface BibleVerseItem {
  readonly verse: number;
  readonly text: string;
}

export interface BibleChapterResponse {
  readonly book: string;
  readonly chapter: number;
  readonly version: string;
  readonly verses: readonly BibleVerseItem[];
}

export interface BibleVerseResponse {
  readonly book: string;
  readonly chapter: number;
  readonly verse: number;
  readonly text: string;
  readonly version: string;
}

export interface StudyTrailItem {
  readonly id: string;
  readonly title: string;
  readonly description?: string | null;
  readonly pillar?: string | null;
  readonly books?: readonly string[];
  readonly articles_count: number;
  readonly lesson_keys?: readonly string[];
  readonly vertical?: Vertical;
}

export interface StudyTrailsResponse {
  readonly items: readonly StudyTrailItem[];
}

@Injectable({ providedIn: 'root' })
export class BibleService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = getApiBaseUrl();

  getBooks(version?: string): Observable<BibleBooksResponse> {
    return this.http.get<BibleBooksResponse>(`${this.baseUrl}/bible/books`, {
      params: buildHttpParams({ version }),
    });
  }

  getChapter(book: string, chapter: number, version?: string): Observable<BibleChapterResponse> {
    return this.http.get<BibleChapterResponse>(`${this.baseUrl}/bible/chapter`, {
      params: buildHttpParams({ book, chapter, version }),
    });
  }

  getVerse(
    book: string,
    chapter: number,
    verse: number,
    version?: string,
  ): Observable<BibleVerseResponse> {
    return this.http.get<BibleVerseResponse>(`${this.baseUrl}/bible/verse`, {
      params: buildHttpParams({ book, chapter, verse, version }),
    });
  }

  listStudyTrails(vertical?: Vertical): Observable<StudyTrailsResponse> {
    return this.http.get<StudyTrailsResponse>(`${this.baseUrl}/study-trails/`, {
      params: buildHttpParams({ vertical }),
    });
  }
}
