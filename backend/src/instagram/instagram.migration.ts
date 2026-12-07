import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateInstagram1796486800000 implements MigrationInterface {
  async up(db: QueryRunner): Promise<void> {
    await db.query(`CREATE TABLE instagram_account (
      id integer PRIMARY KEY AUTOINCREMENT NOT NULL, instagramUserId varchar NOT NULL UNIQUE,
      username varchar NOT NULL, name varchar NOT NULL DEFAULT '', profilePictureUrl varchar NOT NULL DEFAULT '',
      accountType varchar NOT NULL DEFAULT '', accessToken varchar NOT NULL, tokenExpiresAt datetime NOT NULL,
      isActive boolean NOT NULL DEFAULT 1, connectionStatus varchar NOT NULL DEFAULT 'connected',
      lastSyncAt datetime, nextSyncAt datetime, lastSyncError varchar NOT NULL DEFAULT ''
    )`);
    await db.query(`CREATE TABLE instagram_post (
      id integer PRIMARY KEY AUTOINCREMENT NOT NULL, accountId integer NOT NULL,
      instagramMediaId varchar NOT NULL, caption varchar NOT NULL DEFAULT '', mediaType varchar NOT NULL,
      mediaProductType varchar NOT NULL DEFAULT '', mediaUrl varchar NOT NULL DEFAULT '', thumbnailUrl varchar NOT NULL DEFAULT '',
      permalink varchar NOT NULL, publishedAt datetime NOT NULL, showOnWebsite boolean NOT NULL DEFAULT 0,
      isFeatured boolean NOT NULL DEFAULT 0, displayOrder integer NOT NULL DEFAULT 0, isAvailable boolean NOT NULL DEFAULT 1,
      FOREIGN KEY(accountId) REFERENCES instagram_account(id) ON DELETE CASCADE
    )`);
    await db.query(
      'CREATE UNIQUE INDEX instagram_post_media ON instagram_post(accountId, instagramMediaId)',
    );
    await db.query(`CREATE TABLE instagram_settings (
      id integer PRIMARY KEY NOT NULL DEFAULT 1, enabled boolean NOT NULL DEFAULT 0,
      title varchar NOT NULL DEFAULT 'Acompanhe nossas redes sociais',
      subtitle varchar NOT NULL DEFAULT 'Novidades e dicas contábeis para sua empresa.',
      "limit" integer NOT NULL DEFAULT 6, columns integer NOT NULL DEFAULT 3, layout varchar NOT NULL DEFAULT 'grid',
      showCaptions boolean NOT NULL DEFAULT 1, showProfile boolean NOT NULL DEFAULT 1,
      showDate boolean NOT NULL DEFAULT 0, showLink boolean NOT NULL DEFAULT 1,
      syncMinutes integer NOT NULL DEFAULT 30, "order" varchar NOT NULL DEFAULT 'manual'
    )`);
    await db.query('INSERT INTO instagram_settings(id) VALUES (1)');
    await db.query(
      'CREATE TABLE instagram_oauth_state (digest varchar PRIMARY KEY NOT NULL, expiresAt datetime NOT NULL, accountId integer)',
    );
  }

  async down(db: QueryRunner): Promise<void> {
    await db.query('DROP TABLE instagram_oauth_state');
    await db.query('DROP TABLE instagram_settings');
    await db.query('DROP TABLE instagram_post');
    await db.query('DROP TABLE instagram_account');
  }
}
