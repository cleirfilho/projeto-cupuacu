import type * as NfseSdk from '@useinvio/nfse-sdk';

// O backend é CommonJS. A importação nativa preserva o carregamento ESM e os
// caminhos do WebAssembly e dos XSD no pacote, inclusive no build Nx.
const importarSdk = new Function(
  'return import("@useinvio/nfse-sdk")',
) as () => Promise<typeof NfseSdk>;

export const carregarSdk = importarSdk;

export const carregarLibXml = new Function(
  'return import("libxml2-wasm")',
) as () => Promise<typeof import('libxml2-wasm/lib/index.mjs')>;
