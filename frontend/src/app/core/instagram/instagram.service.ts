import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { AuthService } from '../auth/auth.service';

export interface InstagramAccount {
  id: number;
  username: string;
  name: string;
  profilePictureUrl: string;
  accountType: string;
  isActive: boolean;
  connectionStatus: string;
  tokenExpiresAt: string;
  lastSyncAt: string | null;
  lastSyncError: string;
}

export interface InstagramMedia {
  id: number;
  username: string;
  caption: string;
  mediaType: string;
  mediaProductType: string;
  mediaUrl: string;
  thumbnailUrl: string;
  permalink: string;
  publishedAt: string | null;
}

export interface InstagramPost extends InstagramMedia {
  accountId: number;
  showOnWebsite: boolean;
  isFeatured: boolean;
  displayOrder: number;
  isAvailable: boolean;
  accountActive: boolean;
}

export interface InstagramPostsPage {
  items: InstagramPost[];
  page: number;
  pageSize: number;
  total: number;
  accounts: number;
  allPosts: number;
  selected: number;
}

export interface InstagramSettings {
  enabled: boolean;
  title: string;
  subtitle: string;
  limit: number;
  columns: number;
  layout: 'grid' | 'carousel';
  showCaptions: boolean;
  showProfile: boolean;
  showDate: boolean;
  showLink: boolean;
  syncMinutes: number;
  order: 'manual' | 'chronological';
}

export type InstagramFeed = Omit<
  InstagramSettings,
  'enabled' | 'limit' | 'syncMinutes' | 'order'
> & {
  items: InstagramMedia[];
};

@Injectable({ providedIn: 'root' })
export class InstagramService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly base = '/api/admin/instagram';

  private options() {
    return {
      headers: {
        Authorization: 'Bearer ' + (this.auth.getAccessToken() ?? ''),
      },
    };
  }

  accounts() {
    return this.http.get<InstagramAccount[]>(
      this.base + '/accounts',
      this.options(),
    );
  }

  connect(id?: number) {
    const action = id === undefined ? '/connect' : '/' + id + '/reconnect';
    return this.http.post<{ authorization: string }>(
      this.base + '/accounts' + action,
      {},
      this.options(),
    );
  }

  updateAccount(id: number, isActive: boolean) {
    return this.http.patch<InstagramAccount>(
      this.base + '/accounts/' + id,
      { isActive },
      this.options(),
    );
  }

  sync(id: number) {
    return this.http.post<InstagramAccount>(
      this.base + '/accounts/' + id + '/sync',
      {},
      this.options(),
    );
  }

  unlink(id: number) {
    return this.http.delete<void>(
      this.base + '/accounts/' + id,
      this.options(),
    );
  }

  posts(filters: Record<string, string>, page: number) {
    let params = new HttpParams().set('page', page);
    for (const [key, value] of Object.entries(filters)) {
      if (value) params = params.set(key, value);
    }
    return this.http.get<InstagramPostsPage>(this.base + '/posts', {
      ...this.options(),
      params,
    });
  }

  selection() {
    return this.http.get<InstagramPost[]>(
      this.base + '/posts/selection',
      this.options(),
    );
  }

  updatePost(
    id: number,
    values: Partial<Pick<InstagramPost, 'showOnWebsite' | 'isFeatured'>>,
  ) {
    return this.http.patch<InstagramPost>(
      this.base + '/posts/' + id,
      values,
      this.options(),
    );
  }

  bulk(ids: number[], showOnWebsite: boolean) {
    return this.http.patch<void>(
      this.base + '/posts/bulk',
      { ids, showOnWebsite },
      this.options(),
    );
  }

  reorder(ids: number[]) {
    return this.http.patch<void>(
      this.base + '/posts/reorder',
      { ids },
      this.options(),
    );
  }

  settings() {
    return this.http.get<InstagramSettings>(
      this.base + '/settings',
      this.options(),
    );
  }

  updateSettings(settings: InstagramSettings) {
    return this.http.patch<InstagramSettings>(
      this.base + '/settings',
      settings,
      this.options(),
    );
  }

  feed() {
    return this.http.get<InstagramFeed>('/api/public/instagram/feed');
  }
}
