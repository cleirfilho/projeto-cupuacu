import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'node:crypto';
import {
  EntityManager,
  In,
  IsNull,
  LessThanOrEqual,
  MoreThan,
  Repository,
} from 'typeorm';
import {
  InstagramAccount,
  InstagramOAuthState,
  InstagramPost,
  InstagramSettings,
} from './instagram.entities';
import {
  InstagramPostUpdate,
  InstagramPostsQuery,
  InstagramSettingsUpdate,
} from './instagram.dto';
import {
  InstagramMedia,
  InstagramMetaError,
  InstagramMetaService,
} from './instagram-meta.service';

export const oauthStateLifetime = 10 * 60_000;
const day = 86_400_000;
const pageSize = 24;
const rateLimitMessage = 'Limite de requisições do Instagram atingido.';

function digest(state: string) {
  return createHash('sha256').update(state).digest('hex');
}

function url(value?: string, instagramOnly = false) {
  try {
    const parsed = new URL(value ?? '');
    return parsed.protocol === 'https:' &&
      !parsed.username &&
      !parsed.password &&
      (!instagramOnly ||
        ['instagram.com', 'www.instagram.com'].includes(parsed.hostname))
      ? parsed.href
      : '';
  } catch {
    return '';
  }
}

function viewPost(post: InstagramPost) {
  return {
    id: post.id,
    accountId: post.accountId,
    username: post.account.username,
    caption: post.caption,
    mediaType: post.mediaType,
    mediaProductType: post.mediaProductType,
    mediaUrl: post.mediaUrl,
    thumbnailUrl: post.thumbnailUrl,
    permalink: post.permalink,
    publishedAt: post.publishedAt,
    showOnWebsite: post.showOnWebsite,
    isFeatured: post.isFeatured,
    displayOrder: post.displayOrder,
    isAvailable: post.isAvailable,
    accountActive: post.account.isActive,
  };
}

@Injectable()
export class InstagramService implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private readonly syncing = new Set<number>();
  private running = false;
  private transactions: Promise<unknown> = Promise.resolve();

  constructor(
    @InjectRepository(InstagramAccount)
    private readonly accounts: Repository<InstagramAccount>,
    @InjectRepository(InstagramPost)
    private readonly posts: Repository<InstagramPost>,
    @InjectRepository(InstagramSettings)
    private readonly settings: Repository<InstagramSettings>,
    @InjectRepository(InstagramOAuthState)
    private readonly states: Repository<InstagramOAuthState>,
    private readonly meta: InstagramMetaService,
  ) {}

  onModuleInit() {
    this.timer = setInterval(
      () => void this.tick().catch(() => undefined),
      60_000,
    );
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  private transaction<T>(operation: (manager: EntityManager) => Promise<T>) {
    const task = this.transactions.then(() =>
      this.posts.manager.transaction(operation),
    );
    this.transactions = task.catch(() => undefined);
    return task;
  }

  async tick() {
    if (this.running) return;
    this.running = true;
    try {
      const eligible = { isActive: true, connectionStatus: 'connected' };
      const accounts = await this.accounts.find({
        where: [
          { ...eligible, nextSyncAt: IsNull() },
          { ...eligible, nextSyncAt: LessThanOrEqual(new Date()) },
        ],
        select: { id: true },
      });
      for (const account of accounts) {
        await this.sync(account.id).catch(() => undefined);
      }
    } finally {
      this.running = false;
    }
  }

  listAccounts() {
    return this.accounts.find({ order: { username: 'ASC' } });
  }

  async account(id: number) {
    const account = await this.accounts.findOneBy({ id });
    if (!account)
      throw new NotFoundException('Conta do Instagram não encontrada.');
    return account;
  }

  async connect(accountId?: number) {
    if (accountId !== undefined) await this.account(accountId);
    const state = randomBytes(32).toString('base64url');
    const authorization = this.meta.authorization(state);
    await this.states.delete({ expiresAt: LessThanOrEqual(new Date()) });
    await this.states.insert({
      digest: digest(state),
      accountId: accountId ?? null,
      expiresAt: new Date(Date.now() + oauthStateLifetime),
    });
    return { state, authorization };
  }

  async callback(state?: string, browserState?: string, code?: string) {
    if (!state || !/^[\w-]{43}$/.test(state) || state !== browserState)
      throw new BadRequestException('Autorização inválida.');
    const key = digest(state);
    const stateRow = await this.states.findOneBy({
      digest: key,
      expiresAt: MoreThan(new Date()),
    });
    if (
      !stateRow ||
      !(
        await this.states.delete({
          digest: key,
          expiresAt: MoreThan(new Date()),
        })
      ).affected ||
      !code
    ) {
      throw new BadRequestException('Autorização recusada ou expirada.');
    }
    const { token, profile } = await this.meta.exchange(code);
    const instagramUserId = String(profile.user_id);
    const values = {
      username: profile.username,
      name: profile.name ?? '',
      profilePictureUrl: url(profile.profile_picture_url),
      accountType: profile.account_type ?? '',
      accessToken: this.meta.encrypt(token.access_token),
      tokenExpiresAt: this.expires(token.expires_in),
      connectionStatus: 'connected',
      lastSyncError: '',
      nextSyncAt: null,
    };
    if (stateRow.accountId !== null) {
      const result = await this.accounts.update(
        { id: stateRow.accountId, instagramUserId },
        values,
      );
      if (!result.affected)
        throw new ConflictException('Reconecte a mesma conta do Instagram.');
    } else {
      await this.accounts.upsert({ instagramUserId, ...values }, [
        'instagramUserId',
      ]);
    }
  }

  async updateAccount(id: number, isActive: boolean) {
    await this.account(id);
    await this.accounts.update(id, { isActive, nextSyncAt: null });
    return this.account(id);
  }

  async unlink(id: number) {
    if (this.syncing.has(id))
      throw new ConflictException('Aguarde a sincronização atual.');
    if (!(await this.accounts.delete(id)).affected)
      throw new NotFoundException('Conta do Instagram não encontrada.');
  }

  async sync(id: number) {
    if (this.syncing.has(id))
      throw new ConflictException('Sincronização em andamento.');
    this.syncing.add(id);
    try {
      const account = await this.accounts
        .createQueryBuilder('account')
        .addSelect('account.accessToken')
        .where('account.id = :id', { id })
        .getOne();
      if (!account)
        throw new NotFoundException('Conta do Instagram não encontrada.');
      if (!account.isActive || account.connectionStatus !== 'connected') {
        throw new ConflictException(
          'Ative ou reconecte a conta antes de sincronizar.',
        );
      }
      const settings = await this.getSettings();
      const started = Date.now();
      if (
        account.lastSyncError === rateLimitMessage &&
        (account.nextSyncAt?.getTime() ?? 0) > started
      ) {
        throw new ServiceUnavailableException(rateLimitMessage);
      }
      let currentToken = account.accessToken;
      try {
        if (account.tokenExpiresAt.getTime() <= started)
          throw new InstagramMetaError(401, 190);
        let token = this.meta.decrypt(account.accessToken);
        if (account.tokenExpiresAt.getTime() - started <= 7 * day) {
          const renewed = await this.meta.refresh(token);
          token = renewed.access_token;
          const accessToken = this.meta.encrypt(token);
          const updated = await this.accounts.update(
            { id, accessToken: account.accessToken },
            {
              accessToken,
              tokenExpiresAt: this.expires(renewed.expires_in),
            },
          );
          if (!updated.affected)
            throw new ConflictException(
              'A conta foi reconectada durante a sincronização.',
            );
          currentToken = accessToken;
        }
        const incoming = new Map<
          string,
          ReturnType<InstagramService['mediaValues']>
        >();
        for await (const page of this.meta.media(
          account.instagramUserId,
          token,
        )) {
          for (const media of page)
            incoming.set(media.id, this.mediaValues(id, media));
        }
        await this.transaction(async (manager) => {
          const accountRepository = manager.getRepository(InstagramAccount);
          const updated = await accountRepository.update(
            { id, accessToken: currentToken },
            {
              lastSyncAt: new Date(),
              nextSyncAt: new Date(Date.now() + settings.syncMinutes * 60_000),
              lastSyncError: '',
            },
          );
          if (!updated.affected)
            throw new ConflictException(
              'A autorização mudou durante a sincronização.',
            );
          const repository = manager.getRepository(InstagramPost);
          await repository.update(
            { accountId: id, isAvailable: true },
            { isAvailable: false },
          );
          const rows = [...incoming.values()];
          for (let offset = 0; offset < rows.length; offset += 50) {
            await repository.upsert(rows.slice(offset, offset + 50), [
              'accountId',
              'instagramMediaId',
            ]);
          }
        });
      } catch (error) {
        if (error instanceof ConflictException) throw error;
        const revoked =
          error instanceof InstagramMetaError &&
          (error.code === 190 || error.status === 401);
        const limited =
          error instanceof InstagramMetaError &&
          (error.status === 429 ||
            [4, 17, 32, 613, 80002].includes(error.code ?? 0));
        const lastSyncError = revoked
          ? 'Autorização expirada ou revogada. Reconecte a conta.'
          : limited
            ? rateLimitMessage
            : 'Não foi possível sincronizar com o Instagram.';
        await this.accounts.update(
          { id, accessToken: currentToken },
          {
            lastSyncError,
            ...(revoked ? { connectionStatus: 'reconnect' } : {}),
            nextSyncAt: new Date(
              Date.now() +
                Math.max(settings.syncMinutes, limited ? 60 : 0) * 60_000,
            ),
          },
        );
        throw new ServiceUnavailableException(lastSyncError);
      }
      return this.account(id);
    } finally {
      this.syncing.delete(id);
    }
  }

  private expires(seconds: number) {
    if (!Number.isFinite(seconds) || seconds <= 0)
      throw new InstagramMetaError(502);
    return new Date(Date.now() + seconds * 1000);
  }

  private mediaValues(accountId: number, media: InstagramMedia) {
    const publishedAt = new Date(media.timestamp);
    if (!media.id || !Number.isFinite(publishedAt.getTime()))
      throw new InstagramMetaError(502);
    const mediaUrl = url(media.media_url);
    const thumbnailUrl = url(media.thumbnail_url);
    const permalink = url(media.permalink, true);
    return {
      accountId,
      instagramMediaId: media.id,
      mediaType: media.media_type,
      mediaProductType: media.media_product_type ?? '',
      caption: (media.caption ?? '').replaceAll('\u0000', ''),
      mediaUrl,
      thumbnailUrl,
      permalink,
      publishedAt,
      isAvailable: Boolean(permalink && (mediaUrl || thumbnailUrl)),
    };
  }

  async listPosts(query: InstagramPostsQuery) {
    const posts = this.posts
      .createQueryBuilder('post')
      .innerJoinAndSelect('post.account', 'account');
    if (query.accountId)
      posts.andWhere('post.accountId = :accountId', {
        accountId: query.accountId,
      });
    if (query.type === 'REELS')
      posts.andWhere("post.mediaProductType = 'REELS'");
    else if (query.type) {
      posts.andWhere('post.mediaType = :type', { type: query.type });
      if (query.type === 'VIDEO')
        posts.andWhere("post.mediaProductType <> 'REELS'");
    }
    if (query.from)
      posts.andWhere('post.publishedAt >= :from', {
        from: query.from.slice(0, 10),
      });
    if (query.to)
      posts.andWhere("post.publishedAt < date(:to, '+1 day')", {
        to: query.to.slice(0, 10),
      });
    if (query.selected !== undefined)
      posts.andWhere('post.showOnWebsite = :selected', {
        selected: query.selected === 'true',
      });
    if (query.text)
      posts.andWhere('instr(lower(post.caption), lower(:text)) > 0', {
        text: query.text,
      });
    const [items, total] = await posts
      .orderBy('post.publishedAt', 'DESC')
      .addOrderBy('post.id', 'DESC')
      .skip((query.page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();
    const [accounts, allPosts, eligible, settings] = await Promise.all([
      this.accounts.count(),
      this.posts.count(),
      this.visible().getCount(),
      this.getSettings(),
    ]);
    const selected = settings.enabled ? Math.min(settings.limit, eligible) : 0;
    return {
      items: items.map(viewPost),
      total,
      page: query.page,
      pageSize,
      accounts,
      allPosts,
      selected,
    };
  }

  async post(id: number) {
    const post = await this.posts.findOne({
      where: { id },
      relations: { account: true },
    });
    if (!post)
      throw new NotFoundException('Publicação do Instagram não encontrada.');
    return viewPost(post);
  }

  async updatePost(id: number, values: InstagramPostUpdate) {
    await this.updatePosts([id], values);
    return this.post(id);
  }

  async updatePosts(ids: number[], values: InstagramPostUpdate) {
    await this.transaction(async (manager) => {
      const repository = manager.getRepository(InstagramPost);
      for (let offset = 0; offset < ids.length; offset += 200) {
        const selected = In(ids.slice(offset, offset + 200));
        const count = await repository.countBy({ id: selected });
        if (count !== ids.slice(offset, offset + 200).length)
          throw new NotFoundException(
            'Publicação do Instagram não encontrada.',
          );
        if (Object.keys(values).length)
          await repository.update({ id: selected }, values);
      }
    });
  }

  async reorder(ids: number[]) {
    await this.transaction(async (manager) => {
      const repository = manager.getRepository(InstagramPost);
      const selected = await repository.find({
        select: { id: true },
        where: { showOnWebsite: true },
      });
      const current = new Set(selected.map((post) => post.id));
      if (ids.length !== current.size || ids.some((id) => !current.has(id))) {
        throw new ConflictException(
          'A seleção mudou. Atualize a lista antes de ordenar.',
        );
      }
      for (const [index, id] of ids.entries())
        await repository.update(id, { displayOrder: index + 1 });
    });
  }

  async selection() {
    const items = await this.posts
      .createQueryBuilder('post')
      .innerJoinAndSelect('post.account', 'account')
      .where('post.showOnWebsite = true')
      .orderBy(
        'CASE WHEN post.displayOrder = 0 THEN 2147483647 ELSE post.displayOrder END',
        'ASC',
      )
      .addOrderBy('post.publishedAt', 'DESC')
      .addOrderBy('post.id', 'DESC')
      .getMany();
    return items.map(viewPost);
  }

  async getSettings() {
    return this.settings.findOneOrFail({
      where: { id: 1 },
      select: {
        enabled: true,
        title: true,
        subtitle: true,
        limit: true,
        columns: true,
        layout: true,
        showCaptions: true,
        showProfile: true,
        showDate: true,
        showLink: true,
        syncMinutes: true,
        order: true,
      },
    });
  }

  async updateSettings(values: InstagramSettingsUpdate) {
    const current = await this.getSettings();
    if (Object.keys(values).length) await this.settings.update(1, values);
    if (
      values.syncMinutes !== undefined &&
      values.syncMinutes !== current.syncMinutes
    ) {
      await this.accounts.update({ isActive: true }, { nextSyncAt: null });
    }
    return this.getSettings();
  }

  private visible() {
    return this.posts
      .createQueryBuilder('post')
      .innerJoinAndSelect('post.account', 'account')
      .where(
        'post.showOnWebsite = true AND post.isAvailable = true AND account.isActive = true',
      )
      .andWhere("account.connectionStatus = 'connected'")
      .andWhere('account.tokenExpiresAt > :now', { now: new Date() });
  }

  async feed() {
    const {
      enabled,
      title,
      subtitle,
      limit,
      columns,
      layout,
      showCaptions,
      showProfile,
      showDate,
      showLink,
      order,
    } = await this.getSettings();
    const items = enabled
      ? await this.visible()
          .orderBy('post.isFeatured', 'DESC')
          .addOrderBy(
            order === 'manual'
              ? 'CASE WHEN post.displayOrder = 0 THEN 2147483647 ELSE post.displayOrder END'
              : 'post.publishedAt',
            order === 'manual' ? 'ASC' : 'DESC',
          )
          .addOrderBy('post.publishedAt', 'DESC')
          .addOrderBy('post.id', 'DESC')
          .limit(limit)
          .getMany()
      : [];
    return {
      title,
      subtitle,
      columns,
      layout,
      showCaptions,
      showProfile,
      showDate,
      showLink,
      items: items.map((post) => ({
        id: post.id,
        username: showProfile ? post.account.username : '',
        caption: showCaptions ? post.caption : '',
        publishedAt: showDate ? post.publishedAt : null,
        mediaType: post.mediaType,
        mediaProductType: post.mediaProductType,
        mediaUrl: post.mediaUrl,
        thumbnailUrl: post.thumbnailUrl,
        permalink: post.permalink,
      })),
    };
  }
}
