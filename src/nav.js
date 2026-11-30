/* Passa um recado simples de uma tela para outra (ex.: do Painel para a Contagem já no motorista certo). */
let recado = null;
export const definirNav = (x) => { recado = x || null; };
export const consumirNav = () => { const x = recado; recado = null; return x; };
