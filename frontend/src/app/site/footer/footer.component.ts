import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BrandLogoComponent } from '../../core/brand/brand-logo.component';

@Component({
  selector: 'app-footer',
  imports: [BrandLogoComponent, RouterLink],
  templateUrl: './footer.component.html',
})
export class FooterComponent {}
