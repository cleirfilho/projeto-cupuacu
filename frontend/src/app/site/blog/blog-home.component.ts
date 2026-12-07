import {
  afterNextRender,
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { BlogCardComponent } from './blog-card.component';
import { BlogService } from './blog.service';
import { BlogCard } from './blog.types';

@Component({
  selector: 'app-blog-home',
  imports: [BlogCardComponent, RouterLink],
  template: `
    @let publications = posts();
    @if (publications.length) {
      @let single = publications.length === 1;
      <section
        class="site-section bg-body border-top"
        aria-labelledby="home-blog-title"
      >
        <div class="container">
          <div class="row gx-lg-5 gy-4 align-items-center">
            <div [class]="single ? 'col-lg-5' : 'col-12'">
              <div class="section-heading">
                <h2 id="home-blog-title" class="section-title mb-2">
                  Notícias de contabilidade
                </h2>
                <p class="section-copy mb-0">
                  Mudanças fiscais e trabalhistas que afetam sua empresa.
                </p>
                <a class="btn btn-outline-primary mt-3" routerLink="/blog">
                  Acessar o blog
                </a>
              </div>
            </div>
            <div [class]="single ? 'col-lg-7' : 'col-12'">
              <div
                class="row row-cols-1 g-3 g-lg-4"
                [class.row-cols-sm-2]="!single"
                [class.row-cols-lg-3]="publications.length > 2"
              >
                @for (post of publications; track post.id) {
                  <div class="col">
                    <app-blog-card [post]="post" [featured]="single" />
                  </div>
                }
              </div>
            </div>
          </div>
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
