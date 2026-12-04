/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
export const shorthands = undefined;

/**
 * O responsável deixa de ser um atributo do serviço do catálogo e passa a ser definido a cada
 * execução: `Servicos` fica só com descrição e valor, e o funcionário vai para a associativa
 * `ServicosOdS`, preenchido no registro da execução da OS. As linhas já existentes herdam o
 * responsável que o serviço tinha no catálogo.
 *
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const up = (pgm) => {
  pgm.sql(`
    ALTER TABLE "ServicosOdS" ADD COLUMN "codFuncionario" INTEGER;

    UPDATE "ServicosOdS" servicoOdS
    SET    "codFuncionario" = servico."codFuncionario"
    FROM   "Servicos" servico
    WHERE  servico."codServico" = servicoOdS."codServico";

    ALTER TABLE "ServicosOdS" ALTER COLUMN "codFuncionario" SET NOT NULL;
    ALTER TABLE "ServicosOdS"
      ADD CONSTRAINT "ServicosOdS_codFuncionario_fkey" FOREIGN KEY ( "codFuncionario" )
      REFERENCES "Funcionarios" ( "codFuncionario" ) ON DELETE RESTRICT ON UPDATE CASCADE;

    ALTER TABLE "Servicos" DROP CONSTRAINT "Servicos_codFuncionario_fkey";
    ALTER TABLE "Servicos" DROP COLUMN "codFuncionario";
  `);
};

/**
 * Volta o responsável para o catálogo: cada serviço recebe o funcionário da execução mais
 * recente em que apareceu ou, sem execução, o primeiro funcionário cadastrado.
 *
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
export const down = (pgm) => {
  pgm.sql(`
    ALTER TABLE "Servicos" ADD COLUMN "codFuncionario" INTEGER;

    UPDATE "Servicos" servico
    SET    "codFuncionario" = COALESCE(
             (
               SELECT servicoOdS."codFuncionario"
               FROM   "ServicosOdS" servicoOdS
               WHERE  servicoOdS."codServico" = servico."codServico"
               ORDER BY servicoOdS."dtEdicao" DESC
               LIMIT  1
             ),
             ( SELECT MIN( "codFuncionario" ) FROM "Funcionarios" )
           );

    ALTER TABLE "Servicos" ALTER COLUMN "codFuncionario" SET NOT NULL;
    ALTER TABLE "Servicos"
      ADD CONSTRAINT "Servicos_codFuncionario_fkey" FOREIGN KEY ( "codFuncionario" )
      REFERENCES "Funcionarios" ( "codFuncionario" ) ON DELETE RESTRICT ON UPDATE CASCADE;

    ALTER TABLE "ServicosOdS" DROP CONSTRAINT "ServicosOdS_codFuncionario_fkey";
    ALTER TABLE "ServicosOdS" DROP COLUMN "codFuncionario";
  `);
};
