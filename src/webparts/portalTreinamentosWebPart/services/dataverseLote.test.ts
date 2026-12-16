import {
  AadHttpClient
} from '@microsoft/sp-http';

import {
  DataverseService as TipoDataverseService
} from './DataverseService';

// O pacote do SPFx não carrega fora do SharePoint: só a configuração do
// cliente é usada aqui. O serviço é importado depois do mock.
jest.doMock('@microsoft/sp-http', () => ({ AadHttpClient: { configurations: { v1: {} } } }));

const novoServico = async (cliente: AadHttpClient, url: string): Promise<TipoDataverseService> => {
  const modulo = await import(/* webpackChunkName: 'teste-dataverse-lote' */ './DataverseService');
  return new modulo.DataverseService(cliente, url);
};

// Cliente HTTP simulado: responde ao EntityDefinitions e guarda o POST.
const clienteFalso = (respostaLote: { ok: boolean; status: number; texto: string }): { cliente: AadHttpClient; enviados: Array<{ url: string; corpo: string; tipo: string }> } => {
  const enviados: Array<{ url: string; corpo: string; tipo: string }> = [];
  const cliente = {
    get: async (url: string) => ({
      ok: true,
      status: 200,
      json: async () => {
        const nome = /LogicalName='([a-z_]+)'/.exec(url);
        return { EntitySetName: nome ? `${nome[1]}s` : '' };
      },
      text: async () => ''
    }),
    post: async (url: string, _config: unknown, opcoes: { headers: Record<string, string>; body: string }) => {
      enviados.push({ url, corpo: opcoes.body, tipo: opcoes.headers['Content-Type'] });
      return { ok: respostaLote.ok, status: respostaLote.status, text: async () => respostaLote.texto };
    }
  };
  return { cliente: cliente as unknown as AadHttpClient, enviados };
};

describe('DataverseService.executarLote', () => {

  it('envia as operações num único changeset ($batch)', async () => {
    const { cliente, enviados } = clienteFalso({ ok: true, status: 200, texto: '--batchresponse\r\nHTTP/1.1 204 No Content\r\n' });
    const servico = await novoServico(cliente, 'https://org.crm2.dynamics.com/api/data/v9.2/');
    await servico.executarLote([
      { metodo: 'POST', tabela: 'dgt_ambientevalor', dados: { dgt_chave: 'a' } },
      { metodo: 'PATCH', tabela: 'dgt_ambientevalor', id: '{ABC}', dados: { dgt_valortexto: 'b' } },
      { metodo: 'DELETE', tabela: 'dgt_ambientevalor', id: 'def' }
    ]);
    expect(enviados.length).toBe(1);
    const { url, corpo, tipo } = enviados[0];
    expect(url).toBe('https://org.crm2.dynamics.com/api/data/v9.2/$batch');
    expect(tipo).toMatch(/^multipart\/mixed; boundary=batch_/);
    expect(corpo).toContain('Content-Type: multipart/mixed; boundary=changeset_');
    expect(corpo).toContain('POST https://org.crm2.dynamics.com/api/data/v9.2/dgt_ambientevalors HTTP/1.1');
    expect(corpo).toContain('PATCH https://org.crm2.dynamics.com/api/data/v9.2/dgt_ambientevalors(ABC) HTTP/1.1');
    expect(corpo).toContain('DELETE https://org.crm2.dynamics.com/api/data/v9.2/dgt_ambientevalors(def) HTTP/1.1');
    expect(corpo).toContain('{"dgt_chave":"a"}');
    expect((corpo.match(/Content-ID: /g) || []).length).toBe(3);
  });

  it('falha dentro do changeset (mesmo com o lote 200) vira erro com a mensagem do Dataverse', async () => {
    const { cliente } = clienteFalso({ ok: true, status: 200, texto: '--batchresponse\r\nHTTP/1.1 400 Bad Request\r\n\r\n{"error":{"message":"Campo inválido"}}' });
    const servico = await novoServico(cliente, 'https://org/api/data/v9.2');
    await expect(servico.executarLote([{ metodo: 'POST', tabela: 'dgt_ambientevalor', dados: {} }])).rejects.toThrow('Dataverse recusou o lote (400): Campo inválido');
  });

  it('lote vazio não chama o Dataverse; acima de 1000 operações é recusado', async () => {
    const { cliente, enviados } = clienteFalso({ ok: true, status: 200, texto: '' });
    const servico = await novoServico(cliente, 'https://org/api/data/v9.2');
    await servico.executarLote([]);
    expect(enviados.length).toBe(0);
    const muitas = Array.from({ length: 1001 }, () => ({ metodo: 'DELETE' as const, tabela: 'dgt_ambientevalor', id: 'x' }));
    await expect(servico.executarLote(muitas)).rejects.toThrow('limite do Dataverse é 1000');
  });
});
