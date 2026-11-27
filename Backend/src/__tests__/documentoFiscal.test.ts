import { describe, it, expect } from 'vitest';
import {
  documentoFiscalSchema,
  datasDocumentoFiscalSchema,
  ValidarDatasDocumentoFiscal,
  vencimentoDocumentoFiscalSchema,
} from '../shared/documento-fiscal/documentoFiscal.schema';


describe ( 'documentoFiscalSchema', () => {
  const chaveValida = { numero: '000012345', modelo: '01', serie: '01' };

  it ( 'aceita numero/modelo/serie no formato esperado', () => {
    const resultado = documentoFiscalSchema.safeParse ( chaveValida );

    expect ( resultado.success ).toBe ( true );
  } );

  it ( 'rejeita numero com tamanho diferente de 9 dígitos', () => {
    const resultado = documentoFiscalSchema.safeParse ( { ...chaveValida, numero: '123' } );

    expect ( resultado.success ).toBe ( false );
  } );

  it ( 'rejeita modelo com tamanho diferente de 2 dígitos', () => {
    const resultado = documentoFiscalSchema.safeParse ( { ...chaveValida, modelo: '1' } );

    expect ( resultado.success ).toBe ( false );
  } );

  it ( 'rejeita serie com tamanho diferente de 2 dígitos', () => {
    const resultado = documentoFiscalSchema.safeParse ( { ...chaveValida, serie: '123' } );

    expect ( resultado.success ).toBe ( false );
  } );

  it ( 'rejeita caracteres não numéricos', () => {
    const resultado = documentoFiscalSchema.safeParse ( { ...chaveValida, numero: '00001234A' } );

    expect ( resultado.success ).toBe ( false );
  } );
} );

describe ( 'ValidarDatasDocumentoFiscal (RN004)', () => {
  const schema = datasDocumentoFiscalSchema.superRefine ( ValidarDatasDocumentoFiscal );

  // Dia local (hoje − N dias) em "AAAA-MM-DD" (só dia, sem horário nem fuso), como o Frontend envia.
  function DiaAtras ( dias: number )
  {
    const data = new Date();
    data.setDate ( data.getDate() - dias );

    const doisDigitos = ( numero: number ) => String ( numero ).padStart ( 2, '0' );

    return `${ data.getFullYear() }-${ doisDigitos ( data.getMonth() + 1 ) }-${ doisDigitos ( data.getDate() ) }`;
  }

  function Datas ( emissaoDiasAtras: number, chegadaDiasAtras: number )
  {
    return {
      dtEmissao: DiaAtras ( emissaoDiasAtras ),
      dtChegada: DiaAtras ( chegadaDiasAtras ),
    };
  }

  function ErrosDe ( dados: unknown )
  {
    const resultado = schema.safeParse ( dados );

    return resultado.success
      ? []
      : resultado.error.issues.map ( ( issue ) => ( { campo: issue.path[ 0 ], mensagem: issue.message } ) );
  }

  it ( 'aceita chegada posterior à emissão, ambas no passado', () => {
    expect ( ErrosDe ( Datas ( 2, 1 ) ) ).toEqual ( [] );
  } );

  it ( 'aceita chegada no mesmo dia da emissão e emissão/chegada hoje', () => {
    expect ( ErrosDe ( Datas ( 2, 2 ) ) ).toEqual ( [] );
    expect ( ErrosDe ( Datas ( 0, 0 ) ) ).toEqual ( [] );
  } );

  it ( 'rejeita datas inválidas', () => {
    expect ( ErrosDe ( { dtEmissao: 'x', dtChegada: 'y' } ) ).toEqual
    ( [
      { campo: 'dtEmissao', mensagem: 'A data de emissão é inválida.' },
      { campo: 'dtChegada', mensagem: 'A data de chegada é inválida.' },
    ] );
  } );

  it ( 'rejeita data com horário/fuso e dia inexistente no calendário', () => {
    expect ( ErrosDe ( { dtEmissao: '2026-09-01T10:00:00.000Z', dtChegada: '2026-02-30' } ) ).toEqual
    ( [
      { campo: 'dtEmissao', mensagem: 'A data de emissão é inválida.' },
      { campo: 'dtChegada', mensagem: 'A data de chegada é inválida.' },
    ] );
  } );

  it ( 'rejeita emissão futura', () => {
    expect ( ErrosDe ( Datas ( -1, -1 ) ) ).toContainEqual
    (
      { campo: 'dtEmissao', mensagem: 'A data de emissão não pode ser futura.' }
    );
  } );

  it ( 'rejeita chegada anterior à emissão', () => {
    expect ( ErrosDe ( Datas ( 1, 2 ) ) ).toEqual
    ( [
      { campo: 'dtChegada', mensagem: 'A data de chegada não pode ser anterior à data de emissão.' },
    ] );
  } );

  it ( 'rejeita chegada futura', () => {
    expect ( ErrosDe ( Datas ( 1, -1 ) ) ).toEqual
    ( [
      { campo: 'dtChegada', mensagem: 'A data de chegada não pode ser futura.' },
    ] );
  } );
} );

describe ( 'vencimentoDocumentoFiscalSchema (contas a pagar/receber)', () => {
  it ( 'aceita vencimento válido, inclusive no passado ou no futuro', () => {
    expect ( vencimentoDocumentoFiscalSchema.safeParse ( { dtVencimento: '2026-09-01' } ).success ).toBe ( true );
    expect ( vencimentoDocumentoFiscalSchema.safeParse ( { dtVencimento: '2099-01-01' } ).success ).toBe ( true );
    expect ( vencimentoDocumentoFiscalSchema.safeParse ( { dtVencimento: '2026-09-01T10:00:00Z' } ).success ).toBe ( false );
  } );

  it ( 'rejeita vencimento inválido', () => {
    const resultado = vencimentoDocumentoFiscalSchema.safeParse ( { dtVencimento: 'y' } );

    expect ( resultado.success ).toBe ( false );
    expect ( resultado.error?.issues[ 0 ].message ).toBe ( 'A data de vencimento é inválida.' );
  } );
} );
