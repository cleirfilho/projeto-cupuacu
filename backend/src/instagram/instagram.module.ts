import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  InstagramAdminController,
  InstagramController,
} from './instagram.controller';
import {
  InstagramAccount,
  InstagramOAuthState,
  InstagramPost,
  InstagramSettings,
} from './instagram.entities';
import { InstagramMetaService } from './instagram-meta.service';
import { InstagramService } from './instagram.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      InstagramAccount,
      InstagramPost,
      InstagramSettings,
      InstagramOAuthState,
    ]),
  ],
  controllers: [InstagramAdminController, InstagramController],
  providers: [InstagramService, InstagramMetaService],
})
export class InstagramModule {}
