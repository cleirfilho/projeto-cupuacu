import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { BrandLogoComponent } from '../../core/brand/brand-logo.component';

@Component({
  selector: 'app-footer',
  imports: [BrandLogoComponent, RouterLink],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './footer.component.html',
})
export class FooterComponent {
  protected readonly router = inject(Router);
}
