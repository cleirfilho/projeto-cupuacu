import { DatePipe } from '@angular/common';
import {
  afterNextRender,
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { InstagramMediaComponent } from '../../core/instagram/instagram-media.component';
import {
  InstagramFeed,
  InstagramService,
} from '../../core/instagram/instagram.service';

@Component({
  selector: 'app-instagram-feed',
  imports: [DatePipe, InstagramMediaComponent],
  templateUrl: './instagram-feed.component.html',
  styleUrl: './instagram-feed.component.css',
})
export class InstagramFeedComponent {
  private readonly instagram = inject(InstagramService);
  private readonly destroy = inject(DestroyRef);
  protected readonly data = signal<InstagramFeed | null>(null);

  constructor() {
    afterNextRender(() =>
      this.instagram
        .feed()
        .pipe(takeUntilDestroyed(this.destroy))
        .subscribe({
          next: (feed) => this.data.set(feed.items.length ? feed : null),
          error: () => this.data.set(null),
        }),
    );
  }

  protected scroll(list: HTMLElement, direction: number) {
    list.scrollBy({
      left: list.clientWidth * direction,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    });
  }
}
