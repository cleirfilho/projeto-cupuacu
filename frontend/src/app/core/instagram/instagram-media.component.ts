import { Component, input } from '@angular/core';
import { InstagramMedia } from './instagram.service';

@Component({
  selector: 'app-instagram-media',
  template: `
    @let item = post();
    <div class="ratio ratio-1x1 bg-body-secondary overflow-hidden">
      @if (
        item.mediaType === 'VIDEO' &&
        item.mediaUrl &&
        (play() || !item.thumbnailUrl)
      ) {
        <video
          class="object-fit-contain"
          [src]="item.mediaUrl"
          [poster]="item.thumbnailUrl"
          [attr.aria-label]="mediaLabel() + ' de @' + item.username"
          controls
          playsinline
          preload="none"
        ></video>
      } @else if (item.thumbnailUrl || item.mediaUrl) {
        <img
          class="object-fit-cover"
          [src]="item.thumbnailUrl || item.mediaUrl"
          [alt]="
            mediaLabel() +
            (item.username ? ' de @' + item.username : ' do Instagram')
          "
          loading="lazy"
          decoding="async"
        />
      } @else {
        <div class="d-grid align-items-center text-center small">
          Mídia indisponível
        </div>
      }
    </div>
    @if (item.mediaType !== 'IMAGE') {
      <span class="position-absolute top-0 end-0 m-2 badge text-bg-dark">
        <i
          class="bi me-1"
          [class.bi-collection]="item.mediaType === 'CAROUSEL_ALBUM'"
          [class.bi-play-btn]="item.mediaType !== 'CAROUSEL_ALBUM'"
          aria-hidden="true"
        ></i
        >{{ mediaLabel() }}
      </span>
    }
  `,
  host: { class: 'd-block position-relative' },
})
export class InstagramMediaComponent {
  readonly post = input.required<InstagramMedia>();
  readonly play = input(false);
  protected mediaLabel() {
    const media = this.post();
    if (media.mediaProductType === 'REELS') return 'Reel';
    if (media.mediaType === 'CAROUSEL_ALBUM') return 'Carrossel';
    if (media.mediaType === 'VIDEO') return 'Vídeo';
    return 'Imagem';
  }
}
