import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import {
  InstagramFeed,
  InstagramService,
} from '../../core/instagram/instagram.service';
import { InstagramFeedComponent } from './instagram-feed.component';

const media = {
  id: 1,
  username: 'empresa',
  caption: '<b>Legenda externa</b>',
  mediaType: 'IMAGE',
  mediaProductType: 'FEED',
  mediaUrl: 'https://cdn.example.test/img.jpg',
  thumbnailUrl: '',
  permalink: 'https://www.instagram.com/p/123/',
  publishedAt: '2026-10-01T12:00:00Z',
};

const feed: InstagramFeed = {
  title: 'Instagram',
  subtitle: 'Novidades',
  columns: 3,
  layout: 'carousel',
  showCaptions: true,
  showProfile: true,
  showDate: true,
  showLink: true,
  items: [media],
};

describe('InstagramFeedComponent', () => {
  async function render(response: ReturnType<InstagramService['feed']>) {
    TestBed.configureTestingModule({
      providers: [
        { provide: InstagramService, useValue: { feed: () => response } },
      ],
    });
    const fixture = TestBed.createComponent(InstagramFeedComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('mostra as publicações retornadas com legenda em texto e link em nova aba', async () => {
    const section = await render(
      of({ ...feed, items: [media, { ...media, id: 2, username: 'outro' }] }),
    );
    expect(section.querySelectorAll('.instagram-tile')).toHaveLength(2);
    expect(section.querySelector('.instagram-carousel')).not.toBeNull();
    expect(section.querySelector('img')?.getAttribute('loading')).toBe('lazy');
    expect(section.querySelector('.instagram-feed-caption')?.textContent).toBe(
      media.caption,
    );
    expect(section.querySelector('.instagram-feed-caption b')).toBeNull();
    expect(section.querySelector('a')?.target).toBe('_blank');
    expect(section.querySelector('a')?.rel).toContain('noopener');
  });

  it('oculta a seção quando não há publicações', async () => {
    expect(
      (await render(of({ ...feed, items: [] }))).querySelector('section'),
    ).toBeNull();
  });

  it('oculta a seção quando o feed está indisponível', async () => {
    expect(
      (await render(throwError(() => new Error('indisponível')))).querySelector(
        'section',
      ),
    ).toBeNull();
  });
});
