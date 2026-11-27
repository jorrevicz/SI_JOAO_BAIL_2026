import fs from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';
import { runner } from 'node-pg-migrate';

// ============================================================
// Valida a ÚLTIMA migration contra um banco temporário (`npm run migrate:check`):
//
//   1. cria um banco descartável `<banco>_migcheck_<timestamp>` no mesmo servidor de
//      DATABASE_URL (o banco de desenvolvimento nunca é tocado);
//   2. aplica todas as migrations, exceto a última;
//   3. (opcional) executa `--pre-sql <arquivo.sql>` — use para inserir linhas "sujas"
//      (ex.: com NULL) e assim exercitar o backfill da migration;
//   4. aplica a última migration (`up`);
//   5. desfaz a última migration (`down`) — valida a reversibilidade;
//   6. reaplica a última migration (`up`) — valida o ciclo up → down → up;
//   7. descarta o banco temporário, mesmo em caso de falha.
//
// Uso:
//   npm run migrate:check
//   npm run migrate:check -- --pre-sql ./caminho/dados-sujos.sql
//   npm run migrate:check -- --keep      (não descarta o banco, para inspeção manual)
// ============================================================

const PASTA_MIGRATIONS = path.resolve ( process.cwd(), 'src/db/migrations' );
const NOME_BANCO_VALIDO = /^[A-Za-z0-9_]+$/;

interface Argumentos
{
    preSql: string | null;
    manter: boolean;
}

function LerArgumentos ( argv: string[] ): Argumentos
{
    const indicePreSql = argv.indexOf ( '--pre-sql' );

    return {
        preSql: indicePreSql >= 0 ? ( argv[ indicePreSql + 1 ] ?? null ) : null,
        manter: argv.includes ( '--keep' ),
    };
}

function ListarMigrations (): string[]
{
    // Ordena pelo prefixo numérico (timestamp), como o node-pg-migrate faz.
    return fs.readdirSync ( PASTA_MIGRATIONS )
        .filter ( ( arquivo ) => /^\d+_.+\.(js|ts|sql)$/.test ( arquivo ) )
        .sort ( ( a, b ) => Number ( a.split ( '_' )[ 0 ] ) - Number ( b.split ( '_' )[ 0 ] ) );
}

function ExecutarMigrations ( urlBanco: string, direcao: 'up' | 'down', quantidade: number )
{
    return runner
    ({
        databaseUrl:     urlBanco,
        dir:             PASTA_MIGRATIONS,
        direction:       direcao,
        count:           quantidade,
        migrationsTable: 'pgmigrations',
        ignorePattern:   '^\\..+',
        log:             () => {},
    });
}

async function Etapa ( descricao: string, acao: () => Promise < unknown > ): Promise < void >
{
    process.stdout.write ( `• ${ descricao } ... ` );

    try
    {
        await acao();
        console.log ( 'ok' );
    }
    catch ( erro )
    {
        console.log ( 'FALHOU' );
        throw erro;
    }
}

async function Main (): Promise < void >
{
    const urlDesenvolvimento = process.env.DATABASE_URL;

    if ( !urlDesenvolvimento )
    {
        throw new Error ( 'DATABASE_URL não definida.' );
    }

    const { preSql, manter } = LerArgumentos ( process.argv.slice ( 2 ) );

    const migrations = ListarMigrations();

    if ( migrations.length === 0 )
    {
        throw new Error ( 'Nenhuma migration encontrada.' );
    }

    const ultima = migrations[ migrations.length - 1 ];

    const url = new URL ( urlDesenvolvimento );
    const nomeDesenvolvimento = decodeURIComponent ( url.pathname.replace ( /^\//, '' ) );

    if ( !NOME_BANCO_VALIDO.test ( nomeDesenvolvimento ) )
    {
        throw new Error ( `Nome de banco inválido em DATABASE_URL: "${ nomeDesenvolvimento }".` );
    }

    const nomeTemporario = `${ nomeDesenvolvimento }_migcheck_${ Date.now() }`;

    const urlTemporaria = new URL ( urlDesenvolvimento );
    urlTemporaria.pathname = `/${ nomeTemporario }`;

    const sqlManutencao = postgres ( urlDesenvolvimento, { max: 1, onnotice: () => {} } );

    console.log ( `Validando a migration: ${ ultima }` );
    console.log ( `Banco temporário:      ${ nomeTemporario }\n` );

    let criado = false;
    let falhou = false;

    try
    {
        await Etapa ( 'criando banco temporário', async () =>
        {
            await sqlManutencao.unsafe ( `CREATE DATABASE "${ nomeTemporario }"` );
            criado = true;
        } );

        if ( migrations.length > 1 )
        {
            await Etapa ( `aplicando ${ migrations.length - 1 } migration(s) anteriores`,
                () => ExecutarMigrations ( urlTemporaria.toString(), 'up', migrations.length - 1 ) );
        }

        if ( preSql )
        {
            const conteudo = fs.readFileSync ( path.resolve ( preSql ), 'utf8' );
            const sqlTemporario = postgres ( urlTemporaria.toString(), { max: 1, onnotice: () => {} } );

            try
            {
                await Etapa ( `executando dados prévios (${ preSql })`, () => sqlTemporario.unsafe ( conteudo ) );
            }
            finally
            {
                await sqlTemporario.end();
            }
        }

        await Etapa ( 'aplicando a última migration (up)', () => ExecutarMigrations ( urlTemporaria.toString(), 'up', 1 ) );
        await Etapa ( 'desfazendo a última migration (down)', () => ExecutarMigrations ( urlTemporaria.toString(), 'down', 1 ) );
        await Etapa ( 'reaplicando a última migration (up)', () => ExecutarMigrations ( urlTemporaria.toString(), 'up', 1 ) );

        console.log ( '\nMigration válida.' );
    }
    catch ( erro )
    {
        falhou = true;
        console.error ( `\nErro: ${ erro instanceof Error ? erro.message : String ( erro ) }` );
    }
    finally
    {
        if ( criado && !manter )
        {
            await sqlManutencao.unsafe ( `DROP DATABASE IF EXISTS "${ nomeTemporario }" WITH (FORCE)` );
            console.log ( 'Banco temporário descartado.' );
        }
        else if ( criado )
        {
            console.log ( `Banco mantido para inspeção: ${ urlTemporaria.toString() }` );
        }

        await sqlManutencao.end();
    }

    process.exit ( falhou ? 1 : 0 );
}

Main();
