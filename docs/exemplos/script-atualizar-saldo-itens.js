// Script: Atualizar Quantidade Atual dos itens da ata
// Atividade de serviço depois de "Registrar adesão".
// Para cada item da tabela "Itens da ata" com Quantidade Aderida:
//   Quantidade Atual = Quantidade Atual − Quantidade Aderida
// (na primeira adesão, Quantidade Atual vazia = Quantidade para carona).
// A Quantidade para carona (original da ata) nunca é alterada.
// Bloqueia a adesão se algum item ficar com saldo negativo.

// ---- Chaves (confira em Processos › Metadados, "chave: ...") ----
const ITENS = 'itens';                   // tabela Itens da ata
const ITEM = 'item';                     // coluna Item
const QTD_ORIGINAL = 'quantidade';       // Quantidade para carona
const QTD_ADERIDA = 'quantidadeAderida'; // Quantidade Aderida (desta adesão)
const QTD_ATUAL = 'quantidadeAtual';     // Quantidade Atual (saldo)
// Depois de descontar, limpa a Quantidade Aderida para a próxima
// adesão não descontar de novo. (false = mantém o número.)
const LIMPAR_ADERIDA = true;
// -----------------------------------------------------------------

const ler = (texto) => { try { const v = JSON.parse(texto || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
const vazio = (v) => String(v == null ? '' : v).trim() === '';
const numero = (v) => {
  const t = String(v == null ? '' : v).trim().replace(/\s|R\$/g, '');
  if (!t) { return 0; }
  const n = Number(t.indexOf(',') >= 0 ? t.replace(/\./g, '').replace(',', '.') : t);
  return isNaN(n) ? 0 : n;
};

const itens = ler(entrada.valores[ITENS]);
const negativos = [];
let alterados = 0;

const novos = itens.map(linha => {
  const nova = { ...linha };
  // Saldo de partida: a Quantidade Atual, ou a original se ainda vazia.
  const saldo = vazio(linha[QTD_ATUAL]) ? numero(linha[QTD_ORIGINAL]) : numero(linha[QTD_ATUAL]);
  if (vazio(linha[QTD_ADERIDA]) || numero(linha[QTD_ADERIDA]) === 0) {
    if (vazio(linha[QTD_ATUAL]) && !vazio(linha[QTD_ORIGINAL])) { nova[QTD_ATUAL] = String(saldo); }
    return nova;
  }
  const aderida = numero(linha[QTD_ADERIDA]);
  const atual = Number((saldo - aderida).toFixed(6));
  if (atual < 0) {
    negativos.push(`${linha[ITEM]} (saldo ${saldo}, aderido ${aderida})`);
  }
  nova[QTD_ATUAL] = String(atual);
  if (LIMPAR_ADERIDA) { delete nova[QTD_ADERIDA]; }
  alterados++;
  return nova;
});

if (negativos.length > 0) {
  return { erro: `Adesão acima do saldo: ${negativos.join('; ')}.` };
}
if (alterados === 0) {
  // Ajuda a achar a chave certa: lista as colunas que vieram na tabela.
  const chaves = [];
  itens.forEach(l => Object.keys(l).forEach(c => { if (chaves.indexOf(c) < 0) { chaves.push(c); } }));
  const semColuna = !itens.some(l => !vazio(l[QTD_ADERIDA]));
  return {
    erro: semColuna
      ? `Nenhum item com "${QTD_ADERIDA}". Colunas encontradas na tabela: ${chaves.join(', ')}. Ajuste as chaves no topo do script (veja "chave:" em Metadados › Colunas da tabela).`
      : 'Nenhum item com Quantidade Aderida. Informe a quantidade aderida em pelo menos um item.'
  };
}

return {
  valores: { [ITENS]: novos },
  mensagem: `Quantidade Atual atualizada em ${alterados} item(ns).`
};
