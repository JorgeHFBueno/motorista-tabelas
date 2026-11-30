// Cores que mudam com o modo noturno, para usar em sx/style quando a cor clara não é a de um token do tema.
// light-dark() segue o color-scheme que o index.css põe em <html data-tema> (light ou dark): o claro continua igual.
// Em CSS, use light-dark(...) direto ou um bloco [data-tema="dark"].

/** A cor clara de sempre e a sua versão para o fundo escuro. */
export const claroEscuro = (claro: string, escuro: string) => `light-dark(${claro}, ${escuro})`;

/** Fundo pastel (cards das áreas, etiquetas): no escuro, um tom do destaque sobre o fundo dos cards. */
export const fundoSuave = (claro: string, destaque: string, forca = 18) =>
  claroEscuro(claro, `color-mix(in srgb, ${destaque} ${forca}%, #161e26)`);

/** Texto azul-marinho da Ledur (#12293B), que vira quase branco no escuro. */
export const TEXTO_MARINHO = claroEscuro('#12293B', '#E6ECF1');
