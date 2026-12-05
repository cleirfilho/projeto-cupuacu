import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { NgbCollapse } from '@ng-bootstrap/ng-bootstrap';
import { BrandLogoComponent } from '../../core/brand/brand-logo.component';
import { ThemePickerComponent } from '../../core/theme/theme-picker.component';

@Component({
  selector: 'app-site-header',
  imports: [
    BrandLogoComponent,
    ThemePickerComponent,
    NgbCollapse,
    RouterLink,
    RouterLinkActive,
  ],
  templateUrl: './header.component.html',
  styleUrl: './header.component.css',
  changeDetection: ChangeDetectionStrategy.Eager,
  host: { class: 'd-block sticky-top' },
})
export class SiteHeaderComponent {
  protected readonly router = inject(Router);
  protected menuCollapsed = true;

  protected closeMenu() {
    this.menuCollapsed = true;
  }
}
