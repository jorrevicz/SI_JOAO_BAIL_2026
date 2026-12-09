import 'dotenv/config';
import sql from '../lib/db';
import {
  SeedAtendimento,
  SeedCatalogo,
  SeedFinanceiro,
  SeedGeograficoExtra,
  SeedParceiros,
} from './seedCadastros';
import { SeedCompras, SeedOrdensServico, SeedVendas } from './seedCenarios';

// ============================================================
// Seed idempotente — dados para desenvolvimento e testes manuais.
//
// Ordem de dependência:
//   1. geografia (seed.ts) e geografia extra
//   2. catálogo → financeiro → parceiros → atendimento (cadastros — seedCadastros.ts)
//   3. compras → vendas → ordens de serviço (cenários transacionais, pelos services — seedCenarios.ts)
//
// Os cadastros cobrem registros ativos/inativos, com e sem dependentes e com campos opcionais
// preenchidos ou não; os cenários cobrem os estágios de cada fluxo (ver seedCenarios.ts).
// ============================================================

const BRASIL = { pais: 'BRASIL', sigla: 'BRA', ddi: '+55', moeda: 'BRL' };

const ESTADOS = [
  { uf: 'AC', estado: 'ACRE' },
  { uf: 'AL', estado: 'ALAGOAS' },
  { uf: 'AP', estado: 'AMAPÁ' },
  { uf: 'AM', estado: 'AMAZONAS' },
  { uf: 'BA', estado: 'BAHIA' },
  { uf: 'CE', estado: 'CEARÁ' },
  { uf: 'DF', estado: 'DISTRITO FEDERAL' },
  { uf: 'ES', estado: 'ESPÍRITO SANTO' },
  { uf: 'GO', estado: 'GOIÁS' },
  { uf: 'MA', estado: 'MARANHÃO' },
  { uf: 'MT', estado: 'MATO GROSSO' },
  { uf: 'MS', estado: 'MATO GROSSO DO SUL' },
  { uf: 'MG', estado: 'MINAS GERAIS' },
  { uf: 'PA', estado: 'PARÁ' },
  { uf: 'PB', estado: 'PARAÍBA' },
  { uf: 'PR', estado: 'PARANÁ' },
  { uf: 'PE', estado: 'PERNAMBUCO' },
  { uf: 'PI', estado: 'PIAUÍ' },
  { uf: 'RJ', estado: 'RIO DE JANEIRO' },
  { uf: 'RN', estado: 'RIO GRANDE DO NORTE' },
  { uf: 'RS', estado: 'RIO GRANDE DO SUL' },
  { uf: 'RO', estado: 'RONDÔNIA' },
  { uf: 'RR', estado: 'RORAIMA' },
  { uf: 'SC', estado: 'SANTA CATARINA' },
  { uf: 'SP', estado: 'SÃO PAULO' },
  { uf: 'SE', estado: 'SERGIPE' },
  { uf: 'TO', estado: 'TOCANTINS' },
];

// Amostra representativa de cidades por UF (com DDD)
const CIDADES_POR_UF: Record<string, { cidade: string; ddd: string }[]> = {
  SP: [
    { cidade: 'SÃO PAULO', ddd: '11' },
    { cidade: 'CAMPINAS', ddd: '19' },
    { cidade: 'RIBEIRÃO PRETO', ddd: '16' },
    { cidade: 'SANTOS', ddd: '13' },
  ],
  RJ: [
    { cidade: 'RIO DE JANEIRO', ddd: '21' },
    { cidade: 'NITERÓI', ddd: '21' },
    { cidade: 'PETRÓPOLIS', ddd: '24' },
  ],
  MG: [
    { cidade: 'BELO HORIZONTE', ddd: '31' },
    { cidade: 'UBERLÂNDIA', ddd: '34' },
    { cidade: 'CONTAGEM', ddd: '31' },
  ],
  RS: [
    { cidade: 'PORTO ALEGRE', ddd: '51' },
    { cidade: 'CAXIAS DO SUL', ddd: '54' },
    { cidade: 'PELOTAS', ddd: '53' },
  ],
  PR: [
    { cidade: 'CURITIBA', ddd: '41' },
    { cidade: 'LONDRINA', ddd: '43' },
    { cidade: 'MARINGÁ', ddd: '44' },
  ],
  SC: [
    { cidade: 'FLORIANÓPOLIS', ddd: '48' },
    { cidade: 'JOINVILLE', ddd: '47' },
    { cidade: 'BLUMENAU', ddd: '47' },
  ],
  BA: [
    { cidade: 'SALVADOR', ddd: '71' },
    { cidade: 'FEIRA DE SANTANA', ddd: '75' },
    { cidade: 'VITÓRIA DA CONQUISTA', ddd: '77' },
  ],
  PE: [
    { cidade: 'RECIFE', ddd: '81' },
    { cidade: 'CARUARU', ddd: '81' },
    { cidade: 'OLINDA', ddd: '81' },
  ],
  CE: [
    { cidade: 'FORTALEZA', ddd: '85' },
    { cidade: 'CAUCAIA', ddd: '85' },
    { cidade: 'JUAZEIRO DO NORTE', ddd: '88' },
  ],
  GO: [
    { cidade: 'GOIÂNIA', ddd: '62' },
    { cidade: 'APARECIDA DE GOIÂNIA', ddd: '62' },
    { cidade: 'ANÁPOLIS', ddd: '62' },
  ],
  DF: [{ cidade: 'BRASÍLIA', ddd: '61' }],
  AM: [
    { cidade: 'MANAUS', ddd: '92' },
    { cidade: 'PARINTINS', ddd: '92' },
  ],
  PA: [
    { cidade: 'BELÉM', ddd: '91' },
    { cidade: 'ANANINDEUA', ddd: '91' },
  ],
};

async function seedGeografico(): Promise<Record<string, number>> {
  // Paises tem unique index em sigla — usa ON CONFLICT
  const [brasil] = await sql`
    INSERT INTO "Paises" ( "pais", "sigla", "ddi", "moeda" )
    VALUES ( ${BRASIL.pais}, ${BRASIL.sigla}, ${BRASIL.ddi}, ${BRASIL.moeda} )
    ON CONFLICT ( "sigla" ) DO UPDATE SET "pais" = EXCLUDED."pais"
    RETURNING "codPais"
  `;
  const codPais: number = brasil.codPais;

  const estadoMap: Record<string, number> = {};
  for (const est of ESTADOS) {
    const existing = await sql`
      SELECT "codEstado" FROM "Estados"
      WHERE "uf" = ${est.uf} AND "codPais" = ${codPais}
      LIMIT 1
    `;
    if (existing.length > 0) {
      estadoMap[est.uf] = existing[0].codEstado;
    } else {
      const [inserted] = await sql`
        INSERT INTO "Estados" ( "codPais", "uf", "estado" )
        VALUES (${codPais}, ${est.uf}, ${est.estado})
        RETURNING "codEstado"
      `;
      estadoMap[est.uf] = inserted.codEstado;
    }
  }

  for (const [uf, cidades] of Object.entries(CIDADES_POR_UF)) {
    const codEstado = estadoMap[uf];
    if (!codEstado) continue;
    for (const { cidade, ddd } of cidades) {
      const existing = await sql`
        SELECT "codCidade" FROM "Cidades"
        WHERE "cidade" = ${cidade} AND "codEstado" = ${codEstado}
        LIMIT 1
      `;
      if (existing.length === 0) {
        await sql`
          INSERT INTO "Cidades" ( "codEstado", "cidade", "ddd" )
          VALUES ( ${codEstado}, ${cidade}, ${ddd} )
        `;
      }
    }
  }

  return estadoMap;
}

async function contar(tabela: string): Promise<number> {
  const [linha] = await sql`SELECT COUNT(*)::int AS total FROM ${sql(tabela)}`;

  return linha.total;
}

async function main() {
  console.log('Iniciando seed...');

  console.log('  Geografia (Países, Estados, Cidades)...');
  const estadoMap = await seedGeografico();
  await SeedGeograficoExtra();
  console.log(
    `  -> ${await contar('Paises')} países, ${Object.keys(estadoMap).length} estados do Brasil, ${await contar('Cidades')} cidades.`
  );

  console.log('  Catálogo (Categorias, Produtos)...');
  await SeedCatalogo();
  console.log(
    `  -> ${await contar('Categorias')} categorias, ${await contar('Produtos')} produtos.`
  );

  console.log('  Financeiro (Condições, Formas de Pagamento, Parcelas)...');
  await SeedFinanceiro();
  console.log(
    `  -> ${await contar('CondicaoDePagamento')} condições, ${await contar('FormaDePagamento')} formas, ${await contar('Parcelas')} parcelas.`
  );

  console.log('  Parceiros (Fornecedores, Clientes, Veículos, Transportadoras)...');
  await SeedParceiros();
  console.log(
    `  -> ${await contar('Fornecedores')} fornecedores, ${await contar('Clientes')} clientes, ${await contar('Veiculos')} veículos, ${await contar('Transportadoras')} transportadoras.`
  );

  console.log('  Atendimento (Cargos, Funcionários, Serviços, Peças, Procedimentos)...');
  await SeedAtendimento();
  console.log(
    `  -> ${await contar('Cargos')} cargos, ${await contar('Funcionarios')} funcionários, ${await contar('Servicos')} serviços, ${await contar('Pecas')} peças, ${await contar('Procedimentos')} procedimentos.`
  );

  console.log('  Compras (com NF-e de entrada e Contas a Pagar)...');
  await SeedCompras();
  console.log(
    `  -> ${await contar('Compras')} compras, ${await contar('ContasAPagar')} contas a pagar.`
  );

  console.log('  Vendas (com NF-e de saída e Contas a Receber)...');
  await SeedVendas();
  console.log(`  -> ${await contar('Vendas')} vendas.`);

  console.log('  Ordens de Serviço (diagnóstico, execução, faturamento, entrega, cancelamento)...');
  await SeedOrdensServico();
  console.log(
    `  -> ${await contar('OrdemDeServicos')} ordens de serviço, ${await contar('ContasAReceber')} contas a receber.`
  );

  console.log('Seed concluído.');
}

main()
  .catch((err) => {
    console.error('Erro no seed:', err);
    process.exit(1);
  })
  .finally(() => sql.end());
