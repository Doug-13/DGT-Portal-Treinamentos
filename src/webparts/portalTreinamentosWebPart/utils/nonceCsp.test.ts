/**
 * @jest-environment jsdom
 */
import {
  aplicarNonce,
  atributoNonce,
  lerNonceDaPagina
} from './nonceCsp';

import {
  montarDocumentoScript
} from '../services/fluxo/scriptFluxo';

describe('Nonce da política de scripts (CSP) do SharePoint', () => {

  afterEach(() => {
    document.head.innerHTML = '';
  });

  it('lê o nonce das tags <script> da página', () => {
    const script = document.createElement('script');
    script.setAttribute('nonce', '7j7pzipnecp');
    document.head.appendChild(script);
    expect(lerNonceDaPagina()).toBe('7j7pzipnecp');
  });

  it('sem nonce na página (ex.: npm start), não muda nada', () => {
    expect(lerNonceDaPagina()).toBe('');
    expect(atributoNonce('')).toBe('');
    expect(aplicarNonce('<script>x()</script>', '')).toBe('<script>x()</script>');
  });

  it('o quadro do script leva o nonce nas duas tags que o portal monta', () => {
    const documento = montarDocumentoScript('return {};', '7j7pzipnecp');
    expect((documento.match(/<script nonce="7j7pzipnecp">/g) || []).length).toBe(2);
    expect(montarDocumentoScript('return {};')).not.toContain('nonce=');
  });

  it('no componente HTML, todas as tags <script> recebem o nonce (sem duplicar)', () => {
    const html = '<script>a()</script><SCRIPT type="module">b()</SCRIPT><script nonce="outro">c()</script>';
    expect(aplicarNonce(html, '7j7pzipnecp'))
      .toBe('<script nonce="7j7pzipnecp">a()</script><script nonce="7j7pzipnecp" type="module">b()</SCRIPT><script nonce="outro">c()</script>');
  });

  it('nonce com caracteres estranhos é ignorado (não vira HTML)', () => {
    expect(atributoNonce('"><img src=x>')).toBe('');
    expect(aplicarNonce('<script>x()</script>', 'a"b')).toBe('<script>x()</script>');
  });
});
