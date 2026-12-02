import {
  AbstractControl,
  FormBuilder,
  ValidatorFn,
  Validators,
} from '@angular/forms';

export const ufs = [
  'AC',
  'AL',
  'AP',
  'AM',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MT',
  'MS',
  'MG',
  'PA',
  'PB',
  'PR',
  'PE',
  'PI',
  'RJ',
  'RN',
  'RS',
  'RO',
  'RR',
  'SC',
  'SP',
  'SE',
  'TO',
];

export type Mascara = 'cpf' | 'cnpj' | 'cep' | 'telefone';

const tamanhos = { cpf: 11, cnpj: 14, cep: 8, telefone: 11 };

export function semMascara(valor: string, mascara: Mascara) {
  const normalizado =
    mascara === 'cnpj'
      ? valor.toUpperCase().replace(/[^A-Z0-9]/g, '')
      : valor.replace(/\D/g, '');
  return normalizado.slice(0, tamanhos[mascara]);
}

export function mascarar(valor: string, mascara: Mascara) {
  const base = semMascara(valor, mascara);
  if (mascara === 'cep') return base.replace(/^(\d{5})(\d)/, '$1-$2');
  if (mascara === 'cpf')
    return base
      .replace(/^(\d{3})(\d)/, '$1.$2')
      .replace(/^(\d{3}\.\d{3})(\d)/, '$1.$2')
      .replace(/^(\d{3}\.\d{3}\.\d{3})(\d)/, '$1-$2');
  if (mascara === 'cnpj')
    return base
      .replace(/^(..)(.)/, '$1.$2')
      .replace(/^(..\....)(.)/, '$1.$2')
      .replace(/^(..\....\....)(.)/, '$1/$2')
      .replace(/^(..\....\....\/....)(.)/, '$1-$2');
  if (base.length < 3) return base;
  const separador = base.length === 11 ? 7 : 6;
  const final = base.slice(separador);
  return (
    '(' +
    base.slice(0, 2) +
    ') ' +
    base.slice(2, separador) +
    (final ? '-' + final : '')
  );
}

function validCpf(cpf: string) {
  const digito = (base: string) => {
    const soma = [...base].reduce(
      (total, numero, indice) =>
        total + Number(numero) * (base.length + 1 - indice),
      0,
    );
    return ((soma * 10) % 11) % 10;
  };
  return (
    cpf.length === 11 &&
    !/^(\d)\1{10}$/.test(cpf) &&
    digito(cpf.slice(0, 9)) === Number(cpf[9]) &&
    digito(cpf.slice(0, 10)) === Number(cpf[10])
  );
}

function validCnpj(cnpj: string) {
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
  return (
    /^[A-Z0-9]{12}\d{2}$/.test(cnpj) &&
    !/^(\d)\1{13}$/.test(cnpj) &&
    digito(cnpj.slice(0, 12)) === Number(cnpj[12]) &&
    digito(cnpj.slice(0, 13)) === Number(cnpj[13])
  );
}

export function validarMascara(mascara: Mascara, padrao?: RegExp): ValidatorFn {
  return (control) => {
    const texto = control.value as string;
    if (!texto) return null;
    const valor = semMascara(texto, mascara);
    const valido = padrao
      ? padrao.test(valor)
      : mascara === 'cpf'
        ? validCpf(valor)
        : mascara === 'cnpj'
          ? validCnpj(valor)
          : valor.length === tamanhos[mascara];
    return valido ? null : { formato: true };
  };
}

export function texto(max: number, min = 1): ValidatorFn[] {
  return [
    (control) =>
      (control.value as string).trim().length < min ? { texto: true } : null,
    Validators.maxLength(max),
  ];
}

export function enderecoForm(fb: FormBuilder) {
  return fb.nonNullable.group({
    cep: ['', [Validators.required, validarMascara('cep')]],
    logradouro: ['', texto(160)],
    numero: ['', texto(20)],
    complemento: ['', Validators.maxLength(120)],
    bairro: ['', texto(100)],
    cidade: ['', texto(100)],
    uf: [
      '',
      [
        Validators.required,
        (control: AbstractControl<string>) =>
          ufs.includes(control.value) ? null : { formato: true },
      ],
    ],
  });
}

export function empresaForm(fb: FormBuilder) {
  return fb.nonNullable.group({
    cnpj: ['', [Validators.required, validarMascara('cnpj')]],
    razaoSocial: ['', texto(180)],
    nomeFantasia: ['', Validators.maxLength(180)],
    email: ['', [Validators.email, Validators.maxLength(254)]],
    telefone: ['', validarMascara('telefone', /^\d{10,11}$/)],
    endereco: enderecoForm(fb),
  });
}

export function acessoForm(fb: FormBuilder) {
  const senha = fb.nonNullable.control('', [
    Validators.required,
    Validators.minLength(8),
    (control: AbstractControl<string>) =>
      new TextEncoder().encode(control.value).length > 72
        ? { bytes: true }
        : null,
  ]);
  return fb.nonNullable.group(
    {
      senha,
      confirmarSenha: ['', Validators.required],
    },
    {
      validators: (group) =>
        group.get('confirmarSenha')?.value === senha.value
          ? null
          : { senhasDiferentes: true },
    },
  );
}

export type EnderecoForm = ReturnType<typeof enderecoForm>;
export type EmpresaForm = ReturnType<typeof empresaForm>;
export type AcessoForm = ReturnType<typeof acessoForm>;
