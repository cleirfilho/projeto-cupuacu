import { Component, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { WHATSAPP_URL } from '../../core/whatsapp';

interface Service {
  icon: string;
  title: string;
  description: string;
}

@Component({
  selector: 'app-servicos',
  imports: [RouterLink],
  templateUrl: './servicos.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './servicos.component.css',
})
export class ServicosComponent {
  protected readonly whatsappUrl = WHATSAPP_URL;
  protected readonly services: Service[] = [
    {
      icon: 'bi-building',
      title: 'Contabilidade Empresarial',
      description:
        'Organização dos registros contábeis e acompanhamento dos resultados da empresa.',
    },
    {
      icon: 'bi-rocket-takeoff',
      title: 'Abertura de Empresas',
      description:
        'Orientação sobre a constituição e o registro do seu negócio.',
    },
    {
      icon: 'bi-calculator',
      title: 'Planejamento Tributário',
      description:
        'Análise do regime de tributação e das obrigações fiscais da empresa.',
    },
    {
      icon: 'bi-people',
      title: 'Departamento Pessoal',
      description:
        'Processamento da folha de pagamento e acompanhamento das obrigações trabalhistas.',
    },
    {
      icon: 'bi-bar-chart-line',
      title: 'Consultoria Financeira',
      description:
        'Análise de indicadores financeiros para apoiar decisões de gestão.',
    },
    {
      icon: 'bi-file-earmark-check',
      title: 'Regularização Fiscal',
      description:
        'Identificação de pendências fiscais e orientação para regularizá-las.',
    },
  ];
}
