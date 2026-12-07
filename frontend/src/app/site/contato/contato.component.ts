import { Component } from '@angular/core';
import { WHATSAPP_NUMBER, WHATSAPP_URL } from '../../core/whatsapp';

@Component({
  selector: 'app-contato',
  templateUrl: './contato.component.html',
})
export class ContatoComponent {
  protected readonly whatsappNumber = WHATSAPP_NUMBER;
  protected readonly whatsappUrl = WHATSAPP_URL;
}
