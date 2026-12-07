import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('instagram_account')
export class InstagramAccount {
  @PrimaryGeneratedColumn() id!: number;
  @Column({ unique: true }) instagramUserId!: string;
  @Column() username!: string;
  @Column({ default: '' }) name!: string;
  @Column({ default: '' }) profilePictureUrl!: string;
  @Column({ default: '' }) accountType!: string;
  @Column({ select: false }) accessToken!: string;
  @Column() tokenExpiresAt!: Date;
  @Column({ default: true }) isActive!: boolean;
  @Column({ default: 'connected' }) connectionStatus!: string;
  @Column({ type: 'datetime', nullable: true }) lastSyncAt!: Date | null;
  @Column({ type: 'datetime', nullable: true }) nextSyncAt!: Date | null;
  @Column({ default: '' }) lastSyncError!: string;
}

@Entity('instagram_post')
@Index('instagram_post_media', ['accountId', 'instagramMediaId'], {
  unique: true,
})
export class InstagramPost {
  @PrimaryGeneratedColumn() id!: number;
  @Column() accountId!: number;
  @ManyToOne(() => InstagramAccount, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'accountId' })
  account!: InstagramAccount;
  @Column() instagramMediaId!: string;
  @Column({ default: '' }) caption!: string;
  @Column() mediaType!: string;
  @Column({ default: '' }) mediaProductType!: string;
  @Column({ default: '' }) mediaUrl!: string;
  @Column({ default: '' }) thumbnailUrl!: string;
  @Column() permalink!: string;
  @Column() publishedAt!: Date;
  @Column({ default: false }) showOnWebsite!: boolean;
  @Column({ default: false }) isFeatured!: boolean;
  @Column({ default: 0 }) displayOrder!: number;
  @Column({ default: true }) isAvailable!: boolean;
}

@Entity('instagram_settings')
export class InstagramSettings {
  @PrimaryColumn({ type: 'integer', default: 1 }) id!: number;
  @Column({ default: false }) enabled!: boolean;
  @Column({ default: 'Acompanhe nossas redes sociais' }) title!: string;
  @Column({ default: 'Novidades e dicas contábeis para sua empresa.' })
  subtitle!: string;
  @Column({ default: 6 }) limit!: number;
  @Column({ default: 3 }) columns!: number;
  @Column({ default: 'grid' }) layout!: string;
  @Column({ default: true }) showCaptions!: boolean;
  @Column({ default: true }) showProfile!: boolean;
  @Column({ default: false }) showDate!: boolean;
  @Column({ default: true }) showLink!: boolean;
  @Column({ default: 30 }) syncMinutes!: number;
  @Column({ default: 'manual' }) order!: string;
}

@Entity('instagram_oauth_state')
export class InstagramOAuthState {
  @PrimaryColumn() digest!: string;
  @Column() expiresAt!: Date;
  @Column({ type: 'integer', nullable: true }) accountId!: number | null;
}
