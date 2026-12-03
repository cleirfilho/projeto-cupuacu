import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { BlogHomeComponent } from './blog-home.component';
import { BlogService } from './blog.service';
import { BlogCard } from './blog.types';

describe('BlogHomeComponent', () => {
  it('exibe cada publicação em um card, inclusive sem imagem', async () => {
    const firstPost: BlogCard = {
      id: 1,
      title: 'Novidades fiscais',
      slug: 'novidades-fiscais',
      excerpt: 'Confira as mudanças.',
      featuredImage: '/uploads/novidades.webp',
      featuredImageAlt: '',
      category: { id: 1, name: 'Contabilidade', slug: 'contabilidade' },
      author: 'Equipe Kupuaçu',
      publishedAt: null,
      updatedAt: '2026-12-03',
      isFeatured: true,
      isPinned: false,
      viewsCount: 0,
    };
    const secondPost: BlogCard = {
      ...firstPost,
      id: 2,
      title: 'Prazos do mês',
      slug: 'prazos-do-mes',
      featuredImage: '',
    };

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: BlogService,
          useValue: { featured: () => of([firstPost, secondPost]) },
        },
      ],
    });

    const fixture = TestBed.createComponent(BlogHomeComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    const section: HTMLElement = fixture.nativeElement;
    const cards = section.querySelectorAll('article.card');
    expect(cards).toHaveLength(2);
    expect(cards[0].querySelector('h3 a')?.getAttribute('href')).toBe(
      '/blog/novidades-fiscais',
    );
    expect(cards[1].querySelector('h3 a')?.getAttribute('href')).toBe(
      '/blog/prazos-do-mes',
    );
  });
});
