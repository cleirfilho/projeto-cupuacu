import {
  afterNextRender,
  Component,
  DestroyRef,
  inject,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { BlogCardComponent } from './blog-card.component';
import { BlogService } from './blog.service';
import { BlogCard } from './blog.types';

@Component({
  selector: 'app-blog-home',
  imports: [BlogCardComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @if (posts().length) {
      <section
        class="site-section bg-body-tertiary"
        aria-labelledby="home-blog-title"
      >
        <div class="container">
          <div class="section-heading mb-4">
            <h2 id="home-blog-title" class="section-title mb-2">
              Notícias de contabilidade
            </h2>
            <p class="section-copy mb-0">
              Mudanças fiscais e trabalhistas que afetam sua empresa.
            </p>
          </div>
          <div class="row g-3 g-lg-4">
            @for (post of posts(); track post.id) {
              <div class="col-sm-6 col-lg-4">
                <app-blog-card [post]="post" />
              </div>
            }
          </div>
          <a class="btn btn-outline-primary mt-4" routerLink="/blog"
            >Acessar o blog</a
          >
        </div>
      </section>
    }
  `,
})
export class BlogHomeComponent {
  private readonly blog = inject(BlogService);
  private readonly destroy = inject(DestroyRef);
  protected readonly posts = signal<BlogCard[]>([]);

  constructor() {
    afterNextRender(() =>
      this.blog
        .featured(true)
        .pipe(takeUntilDestroyed(this.destroy))
        .subscribe({
          next: (posts) => this.posts.set(posts),
          error: () => this.posts.set([]),
        }),
    );
  }
}
