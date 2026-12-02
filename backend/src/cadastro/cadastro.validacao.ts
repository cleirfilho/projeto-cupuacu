import { BadRequestException } from '@nestjs/common';
import { NovaSenhaDto } from './cadastro.dto';

export function validarCpf(cpf: string) {
  const digito = (base: string) => {
    const soma = [...base].reduce(
      (total, numero, indice) =>
        total + Number(numero) * (base.length + 1 - indice),
      0,
    );
    return ((soma * 10) % 11) % 10;
  };
  if (
    /^(\d)\1{10}$/.test(cpf) ||
    digito(cpf.slice(0, 9)) !== Number(cpf[9]) ||
    digito(cpf.slice(0, 10)) !== Number(cpf[10])
  ) {
    throw new BadRequestException('Informe um CPF válido.');
  }
}

export function validarCnpj(cnpj: string) {
  const digito = (base: string) => {
    const soma = [...base]
      .reverse()
      .reduce(
        (total, caractere, indice) =>
          total + (caractere.charCodeAt(0) - 48) * (2 + (indice % 8)),
        0,
      );
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  if (
    /^(\d)\1{13}$/.test(cnpj) ||
    digito(cnpj.slice(0, 12)) !== Number(cnpj[12]) ||
    digito(cnpj.slice(0, 13)) !== Number(cnpj[13])
  ) {
    throw new BadRequestException('Informe um CNPJ válido.');
  }
}

export function validarSenha({ senha, confirmarSenha }: NovaSenhaDto) {
  if (senha !== confirmarSenha)
    throw new BadRequestException('As senhas precisam ser iguais.');
  if (Buffer.byteLength(senha, 'utf8') > 72)
    throw new BadRequestException('A senha pode ter até 72 bytes.');
}
