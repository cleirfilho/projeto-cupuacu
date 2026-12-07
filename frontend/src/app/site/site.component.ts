import { Component, ChangeDetectionStrategy } from '@angular/core';
import { SimuladorMensalidadeComponent } from '../features/simulador-mensalidade/simulador-mensalidade.component';
import { SiteHeaderComponent } from './header/header.component';
import { BlogHomeComponent } from './blog/blog-home.component';
import { ContatoComponent } from './contato/contato.component';
import { DiferenciaisComponent } from './diferenciais/diferenciais.component';
import { FooterComponent } from './footer/footer.component';
import { HeroComponent } from './hero/hero.component';
import { ServicosComponent } from './servicos/servicos.component';
import { SobreComponent } from './sobre/sobre.component';
import { InstagramFeedComponent } from './instagram/instagram-feed.component';

@Component({
  selector: 'app-site',
  imports: [
    SiteHeaderComponent,
    BlogHomeComponent,
    HeroComponent,
    SobreComponent,
    ServicosComponent,
    DiferenciaisComponent,
    InstagramFeedComponent,
    SimuladorMensalidadeComponent,
    ContatoComponent,
    FooterComponent,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './site.component.html',
})
export class SiteComponent {}
