import { BadRequestException } from '@nestjs/common';
import type { ModeloDto } from './tarefas.dto';
export function deslocar(dia: string, dias: number) {
  const data = new Date(dia + 'T12:00:00Z');
  data.setUTCDate(data.getUTCDate() + dias);
  return data.toISOString().slice(0, 10);
}
export function horaLocal(agora: Date, fuso: string) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: fuso,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
    .format(agora)
    .replace(' ', 'T');
}
export function ocorrencias(m: ModeloDto, desde: string, quantidade: number) {
  if (
    (m.periodicidade === 'Semanal' && m.dia > 6) ||
    (m.periodicidade === 'Anual' && m.dia === 0) ||
    (m.fim && m.fim < m.inicio)
  )
    throw new BadRequestException('Regra de recorrência inválida.');
  let data = desde < m.inicio ? m.inicio : desde;
  const datas: { prazo: string; publicacao: string; periodo: string }[] = [];
  while (datas.length < quantidade && (!m.fim || data <= m.fim)) {
    const instante = new Date(data + 'T12:00:00Z');
    const ano = instante.getUTCFullYear(),
      mes = instante.getUTCMonth() + 1;
    const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
    let prazo: string;
    if (m.periodicidade === 'Semanal')
      prazo = deslocar(data, (m.dia - instante.getUTCDay() + 7) % 7);
    else {
      const mesAlvo = m.periodicidade === 'Anual' ? m.mes : mes;
      const limite =
        mesAlvo === mes
          ? ultimo
          : new Date(Date.UTC(ano, mesAlvo, 0)).getUTCDate();
      prazo = new Date(
        Date.UTC(ano, mesAlvo - 1, Math.min(m.dia || limite, limite), 12),
      )
        .toISOString()
        .slice(0, 10);
    }
    if (prazo >= data && (!m.fim || prazo <= m.fim)) {
      // A segunda-feira identifica a semana mesmo se o dia de vencimento mudar.
      const periodo =
        m.periodicidade === 'Semanal'
          ? deslocar(
              prazo,
              -((new Date(prazo + 'T12:00Z').getUTCDay() + 6) % 7),
            )
          : prazo.slice(0, m.periodicidade === 'Mensal' ? 7 : 4);
      datas.push({
        prazo,
        publicacao: deslocar(prazo, -m.antecedencia) + 'T' + m.hora,
        periodo,
      });
    }
    data =
      m.periodicidade === 'Semanal'
        ? deslocar(prazo, 7)
        : m.periodicidade === 'Anual'
          ? String(ano + 1) + '-01-01'
          : deslocar(data.slice(0, 8) + ultimo, 1);
  }
  return datas;
}
