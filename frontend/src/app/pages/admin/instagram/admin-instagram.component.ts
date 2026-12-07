import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal, TemplateRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { NgbModal, NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';
import { firstValueFrom } from 'rxjs';
import { InstagramMediaComponent } from '../../../core/instagram/instagram-media.component';
import {
  InstagramAccount,
  InstagramPost,
  InstagramPostsPage,
  InstagramService,
  InstagramSettings,
} from '../../../core/instagram/instagram.service';

const emptyFilters = {
  accountId: '',
  type: '',
  selected: '',
  from: '',
  to: '',
  text: '',
};

@Component({
  selector: 'app-admin-instagram',
  imports: [DatePipe, FormsModule, NgbTooltipModule, InstagramMediaComponent],
  templateUrl: './admin-instagram.component.html',
  styleUrl: './admin-instagram.component.css',
})
export class AdminInstagramComponent {
  private readonly instagram = inject(InstagramService);
  private readonly route = inject(ActivatedRoute);
  private readonly modal = inject(NgbModal);
  protected readonly tab = signal<'accounts' | 'posts' | 'settings'>('posts');
  protected readonly accounts = signal<InstagramAccount[]>([]);
  protected readonly page = signal<InstagramPostsPage | null>(null);
  protected readonly settings = signal<InstagramSettings | null>(null);
  protected readonly selection = signal<InstagramPost[] | null>(null);
  protected readonly marked = signal<ReadonlySet<number>>(new Set());
  protected readonly preview = signal<InstagramPost | null>(null);
  protected readonly pendingUnlink = signal<number | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected filters = { ...emptyFilters };
  private applied = { ...emptyFilters };

  constructor() {
    const status = this.route.snapshot.queryParamMap.get('oauth');
    if (status) {
      this.tab.set('accounts');
      this.message.set(
        status === 'connected'
          ? 'Conta autorizada. A sincronização começará em breve.'
          : '',
      );
    }
    void this.reload().then(() => {
      if (status === 'error' && !this.error())
        this.error.set(
          'O Instagram não concluiu a autorização. Tente vincular a conta novamente.',
        );
    });
  }

  private async run(action: () => Promise<void>) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await action();
    } catch (error) {
      const message =
        error instanceof HttpErrorResponse ? error.error?.message : null;
      this.error.set(
        typeof message === 'string'
          ? message
          : Array.isArray(message)
            ? message.join(' ')
            : 'Não foi possível concluir a operação.',
      );
    } finally {
      this.busy.set(false);
    }
  }

  protected reload() {
    return this.run(async () => {
      const [accounts, page] = await Promise.all([
        firstValueFrom(this.instagram.accounts()),
        firstValueFrom(
          this.instagram.posts(this.applied, this.page()?.page ?? 1),
        ),
      ]);
      this.accounts.set(accounts);
      this.page.set(page);
    });
  }

  protected changeTab(tab: 'accounts' | 'posts' | 'settings') {
    if (this.busy()) return;
    this.tab.set(tab);
    this.message.set('');
    this.error.set('');
    if (tab === 'settings') {
      return this.run(async () => {
        this.settings.set(await firstValueFrom(this.instagram.settings()));
      });
    }
    return this.reload();
  }

  protected connect(account?: InstagramAccount) {
    return this.run(async () => {
      const { authorization } = await firstValueFrom(
        this.instagram.connect(account?.id),
      );
      window.location.assign(authorization);
    });
  }

  protected accountAction(
    account: InstagramAccount,
    action: 'sync' | 'toggle' | 'unlink',
  ) {
    return this.run(async () => {
      if (action === 'sync')
        await firstValueFrom(this.instagram.sync(account.id));
      else if (action === 'toggle')
        await firstValueFrom(
          this.instagram.updateAccount(account.id, !account.isActive),
        );
      else {
        await firstValueFrom(this.instagram.unlink(account.id));
        this.pendingUnlink.set(null);
        this.marked.set(new Set());
        if (this.filters.accountId === String(account.id))
          this.filters.accountId = '';
        if (this.applied.accountId === String(account.id))
          this.applied.accountId = '';
      }
      this.accounts.set(await firstValueFrom(this.instagram.accounts()));
      this.selection.set(null);
      await this.loadPage(1);
    });
  }

  protected viewAccount(id: number) {
    this.tab.set('posts');
    this.filters.accountId = String(id);
    return this.applyFilters();
  }

  protected applyFilters() {
    this.applied = { ...this.filters };
    return this.paginate(1);
  }

  protected paginate(page: number) {
    return this.run(() => this.loadPage(page));
  }

  private async loadPage(page: number) {
    const result = await firstValueFrom(
      this.instagram.posts(this.applied, page),
    );
    if (page > 1 && !result.items.length) {
      const lastPage = Math.max(1, Math.ceil(result.total / result.pageSize));
      this.page.set(
        await firstValueFrom(this.instagram.posts(this.applied, lastPage)),
      );
    } else {
      this.page.set(result);
    }
  }

  protected mark(id: number, marked: boolean) {
    const ids = new Set(this.marked());
    if (marked) ids.add(id);
    else ids.delete(id);
    this.marked.set(ids);
  }

  protected clearMarked() {
    this.marked.set(new Set());
  }

  protected openPreview(post: InstagramPost, template: TemplateRef<unknown>) {
    this.preview.set(post);
    this.modal.open(template, {
      ariaLabelledBy: 'instagram-preview-title',
      size: 'lg',
      scrollable: true,
    });
  }

  protected update(
    post: InstagramPost,
    values: Partial<Pick<InstagramPost, 'isFeatured' | 'showOnWebsite'>>,
  ) {
    return this.run(async () => {
      await firstValueFrom(this.instagram.updatePost(post.id, values));
      await this.refreshSelection();
      await this.loadPage(this.page()?.page ?? 1);
    });
  }

  protected bulk(visible: boolean) {
    return this.run(async () => {
      await firstValueFrom(this.instagram.bulk([...this.marked()], visible));
      this.marked.set(new Set());
      await this.refreshSelection();
      await this.loadPage(this.page()?.page ?? 1);
    });
  }

  protected toggleOrder() {
    return this.run(async () => {
      if (this.selection() !== null) this.selection.set(null);
      else this.selection.set(await firstValueFrom(this.instagram.selection()));
    });
  }

  private async refreshSelection() {
    if (this.selection() !== null)
      this.selection.set(await firstValueFrom(this.instagram.selection()));
  }

  protected move(index: number, direction: number) {
    const items = [...(this.selection() ?? [])];
    const position = index + direction;
    if (position < 0 || position >= items.length) return;
    const [item] = items.splice(index, 1);
    items.splice(position, 0, item);
    this.selection.set(items);
  }

  protected saveOrder() {
    return this.run(async () => {
      await firstValueFrom(
        this.instagram.reorder((this.selection() ?? []).map((post) => post.id)),
      );
      this.message.set('Ordem salva.');
    });
  }

  protected saveSettings(draft: InstagramSettings) {
    return this.run(async () => {
      await firstValueFrom(this.instagram.updateSettings(draft));
      this.message.set('Configurações salvas.');
    });
  }
}
