// ============================================================
// NONCE DA POLÍTICA DE SCRIPTS (CSP) DO SHAREPOINT
//
// O SharePoint Online aplica uma Content Security Policy que BLOQUEIA
// script embutido ("inline"), a menos que a tag tenha o nonce da
// página ('nonce-...' em script-src). Os quadros isolados do portal
// (tarefa Script do fluxo e componente HTML) são montados com srcdoc
// e HERDAM essa política: sem o nonce, o script do quadro nem roda
// (no console: "Executing inline script violates ... script-src").
//
// O nonce muda a cada carregamento da página, por isso é lido na hora
// das próprias tags <script> do SharePoint (propriedade .nonce: o
// navegador esconde o atributo depois de carregar). Sem nonce na
// página (ex.: npm start local), nada muda.
// ============================================================

const NONCE_VALIDO = /^[A-Za-z0-9+/=_-]{8,200}$/;

export const lerNonceDaPagina = (doc: Document = document): string => {
  const scripts = doc.getElementsByTagName('script');
  for (let i = 0; i < scripts.length; i++) {
    const script = scripts[i] as HTMLScriptElement;
    const nonce = String(script.nonce || script.getAttribute('nonce') || '').trim();
    if (NONCE_VALIDO.test(nonce)) {
      return nonce;
    }
  }
  return '';
};

// Atributo para as tags <script> que o PORTAL monta.
export const atributoNonce = (nonce: string): string =>
  NONCE_VALIDO.test(nonce || '') ? ` nonce="${nonce}"` : '';

// Acrescenta o nonce em TODAS as tags <script> de um documento (ex.: o
// HTML de um componente, que pode ter os seus próprios scripts).
// Atributos de evento (onclick="...") continuam bloqueados pela política:
// use addEventListener dentro de um <script>.
export const aplicarNonce = (html: string, nonce: string): string =>
  NONCE_VALIDO.test(nonce || '')
    ? (html || '').replace(/<script\b(?![^>]*\bnonce\s*=)/gi, `<script nonce="${nonce}"`)
    : (html || '');
