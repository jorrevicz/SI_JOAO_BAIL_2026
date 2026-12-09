import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../../app';
import sql from '../../lib/db';

// Rotas reais (sem rollback). Identificadores fixos para os cadastros de apoio,
// limpos antes e depois do ciclo completo de execução/aprovação/substituição de
// peças de uma OS (Lote OS-B). O `numOdS` é gerado pelo banco a cada execução —
// não há mais valor fixo a limpar antes da criação.
const PAIS_TESTE = { pais: 'Teste', sigla: 'TE', ddi: '902', moeda: 'BRL' };
// O responsável pelo serviço precisa ter cargo Técnico (regra validada no service).
const CARGO_TESTE = { cargo: 'Técnico' };
const CARGO_NAO_TECNICO = { cargo: 'Atend. ExecTst' };

describe('Ordens de Serviço routes — execução/aprovação (Lote OS-B)', () => {
  let numOdS: number;
  let codCidade: number;
  let codCargo: number;
  let codCliente: number;
  let codFuncionario: number;
  let codCargoNaoTecnico: number;
  let codFuncionarioNaoTecnico: number;
  let codServico: number;
  let codPeca: number;
  let codPecaReprovada: number;
  let codProduto: number;
  // OS aberta sem modelo nem garantia, usada nos testes da ficha do equipamento.
  let numOdSSemModelo: number;
  let codCondDePag: number;

  beforeAll(async () => {
    await sql`DELETE FROM "Servicos" WHERE "servico" = 'Formatação ExecTst'`;
    await sql`DELETE FROM "Pecas" WHERE "peca" IN ( 'Placa ExecTst', 'Placa ExecTst Rep' )`;
    await sql`DELETE FROM "Produtos" WHERE "produto" = 'PRODUTO EXECTST'`;
    await sql`DELETE FROM "Funcionarios" WHERE "funcFone" IN ( '19933333333', '19944444444' )`;
    await sql`DELETE FROM "Cargos" WHERE "cargo" IN ( ${CARGO_TESTE.cargo}, ${CARGO_NAO_TECNICO.cargo} )`;
    await sql`DELETE FROM "Clientes" WHERE "cliente" = 'Cliente ExecTst'`;
    await sql`DELETE FROM "CondicaoDePagamento" WHERE "descricao" = 'Condição ExecTst'`;
    await sql`DELETE FROM "Cidades" WHERE "cidade" = 'Campinas ExecTst'`;
    await sql`DELETE FROM "Estados" WHERE "estado" = 'SP ExecTst'`;
    await sql`DELETE FROM "Paises" WHERE "sigla" = ${PAIS_TESTE.sigla}`;

    const pais = await request(app).post('/api/paises').send(PAIS_TESTE);
    const estado = await request(app)
      .post('/api/estados')
      .send({ codPais: pais.body.codPais, uf: 'SP', estado: 'SP ExecTst' });
    const cidade = await request(app)
      .post('/api/cidades')
      .send({ codEstado: estado.body.codEstado, cidade: 'Campinas ExecTst', ddd: '19' });
    const cargo = await request(app).post('/api/cargos').send(CARGO_TESTE);
    const funcionario = await request(app).post('/api/funcionarios').send({
      codCidade: cidade.body.codCidade,
      codCargo: cargo.body.codCargo,
      funcionario: 'Ana Silva',
      funcFone: '19933333333',
    });
    const cargoNaoTecnico = await request(app).post('/api/cargos').send(CARGO_NAO_TECNICO);
    const funcionarioNaoTecnico = await request(app).post('/api/funcionarios').send({
      codCidade: cidade.body.codCidade,
      codCargo: cargoNaoTecnico.body.codCargo,
      funcionario: 'Bruno Atendente',
      funcFone: '19944444444',
    });
    const servico = await request(app)
      .post('/api/servicos')
      .send({ servico: 'Formatação ExecTst', valor: '150.00' });
    const [produto] = await sql<{ codProd: number }[]>`
      INSERT INTO "Produtos" ( "produto", "undProduto", "codUser" )
      VALUES ( 'PRODUTO EXECTST', 'UN', 1 )
      RETURNING "codProd"
    `;
    codProduto = produto.codProd;
    const peca = await request(app).post('/api/pecas').send({ peca: 'Placa ExecTst', codProduto });
    const pecaReprovada = await request(app)
      .post('/api/pecas')
      .send({ peca: 'Placa ExecTst Rep', codProduto });
    const [condicao] = await sql<{ codCondDePag: number }[]>`
      INSERT INTO "CondicaoDePagamento"
          ( "descricao", "juroCondPag", "multaCondPag", "descontoCondPag", "codUser" )
      VALUES ( 'Condição ExecTst', 0, 0, 0, 1 )
      RETURNING "codCondDePag"
    `;
    codCondDePag = condicao.codCondDePag;

    const cliente = await request(app).post('/api/clientes').send({
      tipoPessoa: 'FISICA',
      codCondDePag,
      cliente: 'Cliente ExecTst',
      codCidade: cidade.body.codCidade,
      enderecoCl: 'Rua X',
      bairroCl: 'Centro',
      cepCl: '13000000',
      cpfCnpjCl: '12345678901',
      inscEstClSubTrib: '123456',
      foneCl: '19999999999',
      email: 'exec@kaneko.com.br',
      dtNascimento: '1990-01-01',
      genero: 'OUTRO',
    });

    codCidade = cidade.body.codCidade;
    codCargo = cargo.body.codCargo;
    codFuncionario = funcionario.body.codFuncionario;
    codCargoNaoTecnico = cargoNaoTecnico.body.codCargo;
    codFuncionarioNaoTecnico = funcionarioNaoTecnico.body.codFuncionario;
    codServico = servico.body.codServico;
    codPeca = peca.body.codPeca;
    codPecaReprovada = pecaReprovada.body.codPeca;
    codCliente = cliente.body.codCliente;

    const ordemServico = await request(app)
      .post('/api/ordens-servico')
      .send({
        codCliente,
        atendente: 'Ana',
        defeito: 'Não liga',
        tipoOdS: 'Garantia',
        aparelho: { modelo: 'Inspiron 15', voltagem: 'Bivolt', garantia: '12 meses' },
      });

    numOdS = ordemServico.body.numOdS;
  });

  afterAll(async () => {
    if (numOdSSemModelo) {
      await sql`DELETE FROM "ProcedimentosOdS" WHERE "numOdS" = ${numOdSSemModelo}`;
      await sql`DELETE FROM "OrdemDeServicos" WHERE "numOdS" = ${numOdSSemModelo}`;
    }
    await sql`DELETE FROM "SubstituirPecasOdS" WHERE "numOdS" = ${numOdS}`;
    await sql`DELETE FROM "OrcamentoPecasOdS" WHERE "numOdS" = ${numOdS}`;
    await sql`DELETE FROM "ServicosOdS" WHERE "numOdS" = ${numOdS}`;
    await sql`DELETE FROM "OrdemDeServicos" WHERE "numOdS" = ${numOdS}`;
    await sql`DELETE FROM "Servicos" WHERE "codServico" = ${codServico}`;
    await sql`DELETE FROM "Pecas" WHERE "codPeca" IN ( ${codPeca}, ${codPecaReprovada} )`;
    await sql`DELETE FROM "Produtos" WHERE "codProd" = ${codProduto}`;
    await sql`DELETE FROM "Clientes" WHERE "codCliente" = ${codCliente}`;
    await sql`DELETE FROM "CondicaoDePagamento" WHERE "codCondDePag" = ${codCondDePag}`;
    await sql`DELETE FROM "Funcionarios" WHERE "codFuncionario" IN ( ${codFuncionario}, ${codFuncionarioNaoTecnico} )`;
    await sql`DELETE FROM "Cargos" WHERE "codCargo" IN ( ${codCargo}, ${codCargoNaoTecnico} )`;
    await sql`DELETE FROM "Cidades" WHERE "codCidade" = ${codCidade}`;

    await sql.end();
  });

  it('a OS nasce com a checklist de todos os procedimentos ativos, na ordem da página Procedimentos', async () => {
    const ativos = await sql<{ codProcedimento: number }[]>`
      SELECT "codProcedimento" FROM "Procedimentos" WHERE "isActive" = true ORDER BY "ordem", "codProcedimento"
    `;
    const res = await request(app).get(`/api/ordens-servico/${numOdS}`);

    expect(
      res.body.procedimentos.map((item: { codProcedimento: number }) => item.codProcedimento)
    ).toEqual(ativos.map((procedimento) => procedimento.codProcedimento));
  });

  it('a OS nasce com situacao=Aberta', async () => {
    const res = await request(app).get(`/api/ordens-servico/${numOdS}`);
    expect(res.status).toBe(200);
    expect(res.body.situacao).toBe('Aberta');
  });

  it('PATCH .../diagnostico reconcilia o orçamento de peças e avança a situação', async () => {
    const res = await request(app)
      .patch(`/api/ordens-servico/${numOdS}/diagnostico`)
      .send({
        historicoManutencao: null,
        procedimentos: [],
        orcamentoPecas: [
          { codPeca, vlrPv: '89.90', aprovado: false },
          { codPeca: codPecaReprovada, vlrPv: '40.00', aprovado: false },
        ],
      });

    expect(res.status).toBe(200);
    expect(res.body.orcamentoPecas).toHaveLength(2);
    expect(
      res.body.orcamentoPecas.every((item: { aprovado: boolean }) => item.aprovado === false)
    ).toBe(true);
    expect(res.body.situacao).toBe('Aguardando aprovação');
  });

  it('PATCH .../orcamento-pecas/:codPeca/reprovar remove o item do orçamento ativo', async () => {
    const res = await request(app).patch(
      `/api/ordens-servico/${numOdS}/orcamento-pecas/${codPecaReprovada}/reprovar`
    );

    expect(res.status).toBe(200);
    expect(res.body.orcamentoPecas).toHaveLength(1);
    expect(res.body.orcamentoPecas[0].codPeca).toBe(codPeca);
  });

  it('PATCH .../substituicao-pecas bloqueia peça sem orçamento aprovado (409)', async () => {
    const res = await request(app)
      .patch(`/api/ordens-servico/${numOdS}/substituicao-pecas`)
      .send({ pecas: [{ codPeca, qtdPeca: 1, vlrUnitarioPeca: 90 }] });

    expect(res.status).toBe(409);
  });

  it('PATCH .../diagnostico grava a aprovação marcada por checkbox e volta a Em execução', async () => {
    const res = await request(app)
      .patch(`/api/ordens-servico/${numOdS}/diagnostico`)
      .send({
        historicoManutencao: null,
        procedimentos: [],
        orcamentoPecas: [{ codPeca, vlrPv: '89.90', aprovado: true }],
      });

    expect(res.status).toBe(200);
    expect(res.body.orcamentoPecas).toHaveLength(1);
    expect(res.body.orcamentoPecas[0].aprovado).toBe(true);
    expect(res.body.situacao).toBe('Em execução');
  });

  it('PATCH .../orcamento-pecas/:codPeca/aprovar mantém o item aprovado', async () => {
    const res = await request(app).patch(
      `/api/ordens-servico/${numOdS}/orcamento-pecas/${codPeca}/aprovar`
    );

    expect(res.status).toBe(200);
    expect(res.body.orcamentoPecas[0].aprovado).toBe(true);
    expect(res.body.situacao).toBe('Em execução');
  });

  it('PATCH .../substituicao-pecas registra a peça já aprovada', async () => {
    const res = await request(app)
      .patch(`/api/ordens-servico/${numOdS}/substituicao-pecas`)
      .send({ pecas: [{ codPeca, qtdPeca: 1, vlrUnitarioPeca: 95 }] });

    expect(res.status).toBe(200);
    expect(res.body.substituicaoPecas).toHaveLength(1);
    expect(res.body.substituicaoPecas[0].vlrUnitarioPeca).toBe('95.00');
  });

  it('PATCH .../diagnostico não deixa desmarcar a aprovação de peça já substituída (409)', async () => {
    const res = await request(app)
      .patch(`/api/ordens-servico/${numOdS}/diagnostico`)
      .send({
        historicoManutencao: null,
        procedimentos: [],
        orcamentoPecas: [{ codPeca, vlrPv: '89.90', aprovado: false }],
      });

    expect(res.status).toBe(409);
  });

  it('PATCH .../execucao sem o responsável do serviço retorna 400', async () => {
    const res = await request(app)
      .patch(`/api/ordens-servico/${numOdS}/execucao`)
      .send({ servicos: [{ codServico, qtdServico: 1 }], obsTecnica: null });

    expect(res.status).toBe(400);
    expect(res.body.erros).toHaveProperty('servicos');
  });

  it('PATCH .../execucao com responsável que não é Técnico retorna 400', async () => {
    const res = await request(app)
      .patch(`/api/ordens-servico/${numOdS}/execucao`)
      .send({
        servicos: [{ codServico, qtdServico: 1, codFuncionario: codFuncionarioNaoTecnico }],
        obsTecnica: null,
      });

    expect(res.status).toBe(400);
    expect(res.body.mensagem).toMatch(/Técnico/);
  });

  it('PATCH .../execucao reconcilia serviços com o responsável e registra a data de execução', async () => {
    const res = await request(app)
      .patch(`/api/ordens-servico/${numOdS}/execucao`)
      .send({
        servicos: [{ codServico, qtdServico: 1, codFuncionario }],
        obsTecnica: 'Placa-mãe trocada',
      });

    expect(res.status).toBe(200);
    expect(res.body.servicos).toHaveLength(1);
    expect(res.body.servicos[0]).toMatchObject({ codFuncionario, funcionario: 'Ana Silva' });
    expect(res.body.obsTecnica).toBe('Placa-mãe trocada');
    expect(res.body.dtExecucao).not.toBeNull();
    expect(res.body.situacao).toBe('Executada');
  });

  it('GET da OS executada mantém as observações técnicas gravadas', async () => {
    const res = await request(app).get(`/api/ordens-servico/${numOdS}`);

    expect(res.body.obsTecnica).toBe('Placa-mãe trocada');
  });

  it('PATCH .../diagnostico depois da execução registrada retorna 409', async () => {
    const res = await request(app)
      .patch(`/api/ordens-servico/${numOdS}/diagnostico`)
      .send({
        historicoManutencao: null,
        procedimentos: [],
        orcamentoPecas: [{ codPeca, vlrPv: '89.90', aprovado: true }],
      });

    expect(res.status).toBe(409);
  });

  describe('aparelho e ficha do equipamento', () => {
    const FICHA = {
      equipamento: 'COMPUTADOR NVIDIA 2015',
      grupoUser: null,
      soEq: 'WINDOWS 10',
      socketEq: '1155',
      memoriaRam: '12G',
      tipoOffice: 'NÃO',
      placaMae: 'INTEL',
      bios: 'LEGACY',
      capacidadeRam: '12GB',
      possuiSSD: true,
      possuiHD: true,
      capacidadeArmz: '1T',
      usoArmz: '50%',
    };

    it('POST abre a OS sem modelo nem garantia do aparelho (opcionais)', async () => {
      const res = await request(app)
        .post('/api/ordens-servico')
        .send({
          codCliente,
          atendente: 'Ana',
          defeito: 'Não liga',
          tipoOdS: 'Normal',
          aparelho: { modelo: '', voltagem: '110', garantia: null },
        });

      expect(res.status).toBe(201);
      expect(res.body.aparelho).toMatchObject({ modelo: null, garantia: null });

      numOdSSemModelo = res.body.numOdS;
    });

    it('PATCH .../diagnostico com campo da ficha em branco responde 400 em português, citando o campo', async () => {
      const res = await request(app)
        .patch(`/api/ordens-servico/${numOdSSemModelo}/diagnostico`)
        .send({
          historicoManutencao: null,
          procedimentos: [],
          orcamentoPecas: [],
          equipamento: { ...FICHA, capacidadeRam: '' },
        });

      expect(res.status).toBe(400);
      expect(res.body.erros.equipamento).toBe('Informe a capacidade de RAM do equipamento.');
    });

    it('PATCH .../diagnostico aceita sistema operacional com números e armazenamento "1T"', async () => {
      const res = await request(app)
        .patch(`/api/ordens-servico/${numOdSSemModelo}/diagnostico`)
        .send({
          historicoManutencao: null,
          procedimentos: [],
          orcamentoPecas: [],
          equipamento: FICHA,
        });

      expect(res.status).toBe(200);
      expect(res.body.equipamento).toMatchObject({ soEq: 'WINDOWS 10', capacidadeArmz: '1T' });
    });
  });
});
