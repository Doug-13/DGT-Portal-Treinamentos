// Script: Atualizar saldo dos itens da ata
// Roda depois de "Registrar adesão". Soma as adesões de cada item
// (tabela Adesões) e grava, na tabela Itens da ata:
//   Quantidade Aderida = soma das adesões do item
//   Quantidade Atual   = Quantidade para carona − Quantidade Aderida
// A "Quantidade para carona" (quantidade original da ata) NUNCA é alterada.
// Também bloqueia se uma adesão citar item que não existe ou passar do saldo.

// ---- Chaves (confira em Processos › Metadados, "chave: ...") ----
const ITENS = 'itens';                  // tabela Itens da ata
const ADESOES = 'adesoes';              // tabela Adesões
const ITEM = 'item';                    // coluna Item (nas duas tabelas)
const QTD_ORIGINAL = 'quantidade';      // Itens: Quantidade para carona
const QTD_ADERIDA = 'quantidadeAderida';// Itens: Quantidade Aderida
const QTD_ATUAL = 'quantidadeAtual';    // Itens: Quantidade Atual
const QTD_ADESAO = 'quantidade';        // Adesões: Quantidade
// -----------------------------------------------------------------

const ler = (texto) => { try { const v = JSON.parse(texto || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
const numero = (v) => {
  const t = String(v == null ? '' : v).trim().replace(/\s|R\$/g, '');
  if (!t) { return 0; }
  const n = Number(t.indexOf(',') >= 0 ? t.replace(/\./g, '').replace(',', '.') : t);
  return isNaN(n) ? 0 : n;
};
const nome = (v) => String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();

const itens = ler(entrada.valores[ITENS]);
const adesoes = ler(entrada.valores[ADESOES]).filter(l => nome(l[ITEM]));

// Soma das adesões por item.
const aderido = {};
adesoes.forEach(l => { aderido[nome(l[ITEM])] = (aderido[nome(l[ITEM])] || 0) + numero(l[QTD_ADESAO]); });

// Adesão com item que não está na ata.
const nomesItens = itens.map(l => nome(l[ITEM]));
const orfaos = Object.keys(aderido).filter(n => nomesItens.indexOf(n) < 0);
if (orfaos.length > 0) {
  const exemplos = adesoes.filter(l => orfaos.indexOf(nome(l[ITEM])) >= 0).map(l => l[ITEM]);
  return { erro: `Item da adesão não existe na ata: ${exemplos.join(', ')}. Use o nome exatamente como em Itens da ata.` };
}

const excedidos = [];
const novos = itens.map(l => {
  if (!nome(l[ITEM])) { return l; }
  const original = numero(l[QTD_ORIGINAL]);
  const usado = aderido[nome(l[ITEM])] || 0;
  const atual = Number((original - usado).toFixed(6));
  if (atual < 0) { excedidos.push(`${l[ITEM]} (saldo ${original}, aderido ${usado})`); }
  return { ...l, [QTD_ADERIDA]: String(usado), [QTD_ATUAL]: String(atual) };
});

if (excedidos.length > 0) {
  return { erro: `Adesão acima do saldo: ${excedidos.join('; ')}.` };
}

const total = Object.keys(aderido).reduce((s, n) => s + aderido[n], 0);
return {
  valores: { [ITENS]: JSON.stringify(novos) },
  mensagem: `Saldo atualizado: ${adesoes.length} linha(s) de adesão, ${total} unidade(s) aderida(s).`
};
