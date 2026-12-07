import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

export interface InstagramMedia {
  id: string;
  caption?: string;
  media_type: string;
  media_product_type?: string;
  media_url?: string;
  thumbnail_url?: string;
  permalink: string;
  timestamp: string;
}

interface MetaToken {
  access_token: string;
  expires_in: number;
}

export class InstagramMetaError extends Error {
  constructor(
    readonly status: number,
    readonly code?: number,
  ) {
    super('Falha na comunicação com o Instagram.');
  }
}

@Injectable()
export class InstagramMetaService {
  constructor(private readonly config: ConfigService) {}

  private credentials() {
    const id = this.config.get<string>('INSTAGRAM_APP_ID');
    const secret = this.config.get<string>('INSTAGRAM_APP_SECRET');
    const redirect = this.config.get<string>('INSTAGRAM_REDIRECT_URI');
    if (!id || !secret || !redirect)
      throw new ServiceUnavailableException(
        'Configure o aplicativo Instagram no servidor.',
      );
    this.key();
    return { id, secret, redirect };
  }

  private key() {
    const value = this.config.get<string>('INSTAGRAM_TOKEN_KEY', '');
    if (!/^[0-9a-f]{64}$/i.test(value))
      throw new ServiceUnavailableException(
        'Configure a chave de criptografia do Instagram.',
      );
    return Buffer.from(value, 'hex');
  }

  encrypt(token: string) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key(), iv);
    const data = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
  }

  decrypt(token: string) {
    const data = Buffer.from(token, 'base64');
    const cipher = createDecipheriv(
      'aes-256-gcm',
      this.key(),
      data.subarray(0, 12),
    );
    cipher.setAuthTag(data.subarray(12, 28));
    return Buffer.concat([
      cipher.update(data.subarray(28)),
      cipher.final(),
    ]).toString('utf8');
  }

  authorization(state: string) {
    const { id, redirect } = this.credentials();
    return (
      'https://www.instagram.com/oauth/authorize?' +
      new URLSearchParams({
        client_id: id,
        redirect_uri: redirect,
        response_type: 'code',
        scope: 'instagram_business_basic',
        enable_fb_login: '0',
        force_authentication: '1',
        state,
      })
    );
  }

  async exchange(code: string) {
    const { id, secret, redirect } = this.credentials();
    const body = new FormData();
    for (const [key, value] of Object.entries({
      client_id: id,
      client_secret: secret,
      redirect_uri: redirect,
      grant_type: 'authorization_code',
      code,
    }))
      body.set(key, value);
    type ShortToken = { access_token?: string };
    const result = await this.request<ShortToken & { data?: ShortToken[] }>(
      'https://api.instagram.com/oauth/access_token',
      { method: 'POST', body },
    );
    const shortToken = result.data?.[0]?.access_token ?? result.access_token;
    if (!shortToken) throw new InstagramMetaError(502);
    const token = await this.graph<MetaToken>('/access_token', {
      grant_type: 'ig_exchange_token',
      client_secret: secret,
      access_token: shortToken,
    });
    const profile = await this.profile(token.access_token);
    if (!profile.user_id || !profile.username)
      throw new InstagramMetaError(502);
    return { token, profile };
  }

  private async profile(token: string) {
    type Profile = {
      user_id: string;
      username: string;
      name?: string;
      profile_picture_url?: string;
      account_type?: string;
    };
    const path = this.versioned('/me');
    const fields = 'user_id,username,name,profile_picture_url';
    const get = async (fields: string) => {
      const profile = await this.graph<Profile & { data?: Profile[] }>(
        path,
        { fields },
        token,
      );
      return profile.data?.[0] ?? profile;
    };
    try {
      return await get(fields + ',account_type');
    } catch (error) {
      if (!(error instanceof InstagramMetaError) || error.code !== 100)
        throw error;
      return get(fields);
    }
  }

  refresh(token: string) {
    return this.graph<MetaToken>('/refresh_access_token', {
      grant_type: 'ig_refresh_token',
      access_token: token,
    });
  }

  async *media(userId: string, token: string) {
    let after: string | undefined;
    const visited = new Set<string>();
    do {
      const page = await this.graph<{
        data: InstagramMedia[];
        paging?: { next?: string; cursors?: { after?: string } };
      }>(
        this.versioned('/' + encodeURIComponent(userId) + '/media'),
        {
          fields:
            'id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp',
          limit: '100',
          ...(after ? { after } : {}),
        },
        token,
      );
      if (!Array.isArray(page.data)) throw new InstagramMetaError(502);
      yield page.data;
      if (!page.paging?.next) return;
      after = page.paging.cursors?.after;
      if (!after || visited.has(after)) throw new InstagramMetaError(502);
      visited.add(after);
    } while (after);
  }

  private versioned(path: string) {
    const version = this.config.get<string>('INSTAGRAM_GRAPH_VERSION', 'v27.0');
    if (!/^v\d+\.\d+$/.test(version)) throw new InstagramMetaError(500);
    return '/' + version + path;
  }

  private graph<T>(
    path: string,
    parameters: Record<string, string>,
    token?: string,
  ) {
    return this.request<T>(
      'https://graph.instagram.com' +
        path +
        '?' +
        new URLSearchParams(parameters),
      token ? { headers: { Authorization: 'Bearer ' + token } } : undefined,
    );
  }

  private async request<T>(url: string, options?: RequestInit): Promise<T> {
    try {
      const response = await fetch(url, {
        ...options,
        redirect: 'error',
        signal: AbortSignal.timeout(15_000),
      });
      const data = (await response.json()) as T & { error?: { code?: number } };
      if (!response.ok || data.error)
        throw new InstagramMetaError(response.status, data.error?.code);
      return data as T;
    } catch (error) {
      if (error instanceof InstagramMetaError) throw error;
      throw new InstagramMetaError(502);
    }
  }
}
