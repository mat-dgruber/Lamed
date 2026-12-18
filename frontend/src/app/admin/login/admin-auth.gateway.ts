import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';

interface LamedFirebaseWindow extends Window {
  __LAMED_FIREBASE_CONFIG__?: {
    apiKey?: string;
    authDomain?: string;
  };
}

@Injectable({ providedIn: 'root' })
export class AdminAuthGateway {
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);

  async signInWithEmailPassword(email: string, password: string): Promise<string> {
    if (!isPlatformBrowser(this.platformId)) {
      throw new Error('AUTH_BROWSER_ONLY');
    }

    const apiKey = this.readFirebaseApiKey();
    if (!apiKey) {
      throw new Error('AUTH_CONFIG_MISSING');
    }

    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          password,
          returnSecureToken: true,
        }),
      },
    );

    if (!response.ok) {
      throw new Error('AUTH_FAILED');
    }

    const payload = (await response.json()) as { idToken?: string };
    if (!payload.idToken) {
      throw new Error('AUTH_TOKEN_MISSING');
    }

    return payload.idToken;
  }

  private readFirebaseApiKey(): string | null {
    const win = this.document.defaultView as LamedFirebaseWindow | null;
    const fromWindow = win?.__LAMED_FIREBASE_CONFIG__?.apiKey?.trim();
    if (fromWindow) {
      return fromWindow;
    }

    const fromMeta = this.document.head
      .querySelector('meta[name="lamed-firebase-api-key"]')
      ?.getAttribute('content')
      ?.trim();
    return fromMeta || null;
  }
}
