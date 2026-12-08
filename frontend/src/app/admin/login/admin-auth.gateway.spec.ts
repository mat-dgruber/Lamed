import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminAuthGateway } from './admin-auth.gateway';

describe('AdminAuthGateway', () => {
  afterEach(() => {
    delete (window as unknown as { __LAMED_FIREBASE_CONFIG__?: unknown }).__LAMED_FIREBASE_CONFIG__;
    delete (window as unknown as { google?: unknown }).google;
    document.head
      .querySelectorAll('meta[name="lamed-firebase-api-key"], meta[name="lamed-google-client-id"]')
      .forEach((el) => el.remove());
    vi.restoreAllMocks();
  });

  it('signs in via Firebase Identity Toolkit REST API using runtime config', async () => {
    (window as unknown as { __LAMED_FIREBASE_CONFIG__: { apiKey: string } }).__LAMED_FIREBASE_CONFIG__ =
      { apiKey: 'test-firebase-key' };

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ idToken: 'id-token-xyz' }),
    } as Response);

    TestBed.configureTestingModule({});
    const gateway = TestBed.inject(AdminAuthGateway);

    const token = await gateway.signInWithEmailPassword('user@lamed148.com.br', 'secret');
    expect(token).toBe('id-token-xyz');
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=test-firebase-key',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('throws when Firebase API key is missing or response is not ok', async () => {
    TestBed.configureTestingModule({});
    const gateway = TestBed.inject(AdminAuthGateway);

    await expect(gateway.signInWithEmailPassword('a@b.com', '123')).rejects.toThrow(
      'AUTH_CONFIG_MISSING',
    );

    const meta = document.createElement('meta');
    meta.setAttribute('name', 'lamed-firebase-api-key');
    meta.setAttribute('content', 'meta-key');
    document.head.appendChild(meta);

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      json: async () => ({}),
    } as Response);

    await expect(gateway.signInWithEmailPassword('a@b.com', '123')).rejects.toThrow('AUTH_FAILED');
  });

  it('signs in with Google Identity Services credential and exchanges via signInWithIdp', async () => {
    const apiMeta = document.createElement('meta');
    apiMeta.setAttribute('name', 'lamed-firebase-api-key');
    apiMeta.setAttribute('content', 'meta-key');
    document.head.appendChild(apiMeta);

    const clientMeta = document.createElement('meta');
    clientMeta.setAttribute('name', 'lamed-google-client-id');
    clientMeta.setAttribute('content', 'google-client-123');
    document.head.appendChild(clientMeta);

    let capturedCb: ((resp: { credential?: string }) => void) | null = null;
    (window as unknown as { google: unknown }).google = {
      accounts: {
        id: {
          initialize: (cfg: { callback: (resp: { credential?: string }) => void }) => {
            capturedCb = cfg.callback;
          },
          prompt: () => {
            capturedCb?.({ credential: 'google-jwt-123' });
          },
        },
      },
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ idToken: 'firebase-idp-token' }),
    } as Response);

    TestBed.configureTestingModule({});
    const gateway = TestBed.inject(AdminAuthGateway);
    const token = await gateway.signInWithGoogle();
    expect(token).toBe('firebase-idp-token');
  });
});
