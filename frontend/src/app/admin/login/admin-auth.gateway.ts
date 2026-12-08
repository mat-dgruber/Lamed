import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';

interface LamedFirebaseWindow extends Window {
  __LAMED_FIREBASE_CONFIG__?: {
    apiKey?: string;
    authDomain?: string;
  };
  google?: {
    accounts?: {
      id?: {
        initialize: (config: {
          client_id: string;
          callback: (response: { credential?: string }) => void;
        }) => void;
        prompt: () => void;
      };
    };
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

  async signInWithGoogle(): Promise<string> {
    if (!isPlatformBrowser(this.platformId)) {
      throw new Error('AUTH_BROWSER_ONLY');
    }

    const apiKey = this.readFirebaseApiKey();
    const clientId = this.readGoogleClientId();
    const googleAccounts = (this.document.defaultView as LamedFirebaseWindow | null)?.google
      ?.accounts?.id;

    if (!apiKey || !clientId || !googleAccounts) {
      throw new Error('GOOGLE_AUTH_UNAVAILABLE');
    }

    const googleCredential = await new Promise<string>((resolve, reject) => {
      try {
        googleAccounts.initialize({
          client_id: clientId,
          callback: (resp) => {
            if (resp.credential) {
              resolve(resp.credential);
            } else {
              reject(new Error('GOOGLE_NO_CREDENTIAL'));
            }
          },
        });
        googleAccounts.prompt();
      } catch {
        reject(new Error('GOOGLE_PROMPT_FAILED'));
      }
    });

    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          postBody: `id_token=${encodeURIComponent(googleCredential)}&providerId=google.com`,
          requestUri: this.document.location?.origin ?? 'https://lamed148.com.br',
          returnIdpCredential: true,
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

  private readGoogleClientId(): string | null {
    return (
      this.document.head
        .querySelector('meta[name="lamed-google-client-id"]')
        ?.getAttribute('content')
        ?.trim() || null
    );
  }
}
