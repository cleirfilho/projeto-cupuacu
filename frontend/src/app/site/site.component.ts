import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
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
    RouterLink,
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
  templateUrl: './site.component.html',
  styleUrl: './site.component.css',
})
export class SiteComponent {}
