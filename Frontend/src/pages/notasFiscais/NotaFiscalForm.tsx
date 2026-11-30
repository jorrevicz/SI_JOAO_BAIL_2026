import { useEffect, useState } from 'react';
import { ApiError } from '../../services/api';
import { comprasService } from '../../services/compras';
import { transportadorasService } from '../../services/transportadoras';
import { veiculosService, type Veiculo } from '../../services/veiculos';
import { type NotaFiscalDetalhe } from '../../services/notasFiscais';
import { ConfirmarSenhaModal } from '../../components/confirmarSenha';
import { formatarData } from '../../utils/formatters';
import
{
  FormModal, FormSecao, FormCampo, FormAcoes, Botao,
  TabelaWrapper, Tabela, Alerta,
  InfoBlock,
} from './style';

// A NF-e nasce com o lançamento da compra e é a consulta da compra lançada (a compra não
// tem consulta própria). consulta: só leitura. cancelar: a mesma consulta + justificativa e
// popup de reautenticação (RN003 transversal) — cancela a compra, e com ela a nota e as
// contas a pagar (não há cancelamento avulso da nota).
export type ModoNotaFiscal = 'consulta' | 'cancelar';

interface Props
{
  modo:        ModoNotaFiscal;
  nota:        NotaFiscalDetalhe;
  onConcluido: () => void;
  onFechar:    () => void;
}

const TITULOS: Record < ModoNotaFiscal, string > = {
  consulta: 'Consultar compra (nota fiscal)',
  cancelar: 'Cancelar compra',
};

export default function NotaFiscalForm ( { modo, nota, onConcluido, onFechar }: Props )
{
  const cancelando = modo === 'cancelar';

  const [ veiculo, setVeiculo ]                   = useState < Veiculo | null > ( null );
  const [ justificativa, setJustificativa ]       = useState ( nota.justificativaCancelamento ?? '' );
  const [ confirmandoSenha, setConfirmandoSenha ] = useState ( false );
  const [ erro, setErro ]             = useState ( '' );
  const [ errosCampo, setErrosCampo ] = useState < Record < string, string > > ( {} );
  const [ enviando, setEnviando ]     = useState ( false );

  // Veículo da transportadora da compra (o cadastro da transportadora guarda só `codVeiculo`).
  useEffect ( () =>
  {
    let ativo = true;

    if ( nota.codTransp === null )
    {
      return;
    }

    transportadorasService
      .obter ( nota.codTransp )
      .then ( ( transportadora ) =>
        transportadora.codVeiculo !== null ? veiculosService.obter ( transportadora.codVeiculo ) : null
      )
      .then ( ( oVeiculo ) =>
      {
        if ( ativo )
        {
          setVeiculo ( oVeiculo );
        }
      } )
      .catch ( ( err ) =>
      {
        if ( ativo )
        {
          setErro ( ( err as Error ).message );
        }
      } );

    return () =>
    {
      ativo = false;
    };
  }, [ nota.codTransp ] );

  const submit = ( evento: React.SyntheticEvent ) =>
  {
    evento.preventDefault();

    if ( cancelando )
    {
      setConfirmandoSenha ( true );
    }
  };

  // RN014 — o cancelamento é da compra (soft delete); a nota e as contas a pagar dependem
  // dela e caem juntas. O Backend recusa (409) se alguma parcela já foi paga.
  const ConfirmarCancelamento = async () =>
  {
    setConfirmandoSenha ( false );
    setEnviando ( true );
    setErro ( '' );
    setErrosCampo ( {} );

    try
    {
      await comprasService.cancelar (
        { numero: nota.numero, modelo: nota.modelo, serie: nota.serie, codForn: nota.codFornecedor },
        { justificativaCancelamento: justificativa }
      );
      onConcluido();
    }
    catch ( err )
    {
      if ( err instanceof ApiError && err.erros )
      {
        setErrosCampo ( err.erros );
      }
      else
      {
        setErro ( ( err as Error ).message );
      }
    }
    finally
    {
      setEnviando ( false );
    }
  };

  const avisoSituacao = nota.isActive ? 'Compra lançada — nota fiscal gerada.' : 'Compra cancelada — nota fiscal cancelada.';

  return (
    <>
      <FormModal titulo={ TITULOS[ modo ] } erro={ erro } onFechar={ onFechar } onSubmit={ submit }>
        <Alerta role="status">{ avisoSituacao }</Alerta>

        {
          cancelando && (
            <Alerta role="status">
              Cancelar a compra cancela também a nota fiscal e as contas a pagar dela e estorna o estoque
              e o custo médio dos produtos. Não é possível cancelar se alguma parcela já foi paga.
            </Alerta>
          )
        }

        {/* Documento — as mesmas chaves da compra */}
        <FormSecao>
          <FormCampo label="Modelo" colunas={ 1 }>
            <input className="numerico" disabled readOnly value={ nota.modelo } />
          </FormCampo>
          <FormCampo label="Série" colunas={ 1 }>
            <input className="numerico" disabled readOnly value={ nota.serie } />
          </FormCampo>
          <FormCampo label="Número" colunas={ 2 }>
            <input className="numerico" disabled readOnly value={ nota.numero } />
          </FormCampo>
        </FormSecao>

        {/* Datas da nota = emissão e chegada da compra */}
        <FormSecao>
          <FormCampo label="Emissão" colunas={ 2.3 }>
            <input disabled readOnly value={ formatarData ( nota.dhEmiNfe ) } />
          </FormCampo>
          <FormCampo label="Chegada" colunas={ 2.3 }>
            <input disabled readOnly value={ nota.dhSaiNfe ? formatarData ( nota.dhSaiNfe ) : '' } />
          </FormCampo>
          <FormCampo label="Frete por conta" colunas={ 2.3 }>
            <input disabled readOnly value={ nota.fretePorConta } />
          </FormCampo>
        </FormSecao>

        <FormSecao>
          <FormCampo colunas={ 12 }>
            <h4>Remetente</h4>
          </FormCampo>
        </FormSecao>

        <FormSecao>
          <FormCampo label="Cód. Fornecedor" colunas={ 1.5 }>
            <input className="numerico" disabled readOnly value={ nota.codFornecedor } />
          </FormCampo>
          <FormCampo label="Emitente" colunas={ 6 }>
            <input disabled readOnly value={ nota.fornecedor } />
          </FormCampo>
        </FormSecao>

        <FormSecao>
          <FormCampo colunas={ 12 }>
            <h4>Transportadora</h4>
          </FormCampo>
        </FormSecao>

        {
          nota.codTransp === null
            ? (
              <FormSecao>
                <FormCampo label="Transportadora" colunas={ 4 }>
                  <input disabled readOnly value="— (compra sem transportadora)" />
                </FormCampo>
              </FormSecao>
            )
            : (
              <FormSecao>
                <FormCampo label="Cód. Transportadora" colunas={ 1.5 }>
                  <input className="numerico" disabled readOnly value={ nota.codTransp } />
                </FormCampo>
                <FormCampo label="Razão social" colunas={ 5 }>
                  <input disabled readOnly value={ nota.transportadora ?? '' } />
                </FormCampo>
                <FormCampo label="Placa do veículo" colunas={ 1.5 }>
                  <input disabled readOnly value={ veiculo?.placaVeiculo ?? '' } />
                </FormCampo>
              </FormSecao>
            )
        }

        {/* Itens — quantidade, valor e desconto copiados da compra */}
        <FormSecao>
          <FormCampo colunas={ 12 }>
            <h4>Dados do Produto</h4>
          </FormCampo>
        </FormSecao>

        <TabelaWrapper>
          <Tabela>
            <thead>
              <tr>
                <th className="numerico">Código</th>
                <th>Produto</th>
                <th>Und.</th>
                <th className="numerico">Qtd.</th>
                <th className="numerico">Valor unit. (R$)</th>
                <th className="numerico">Desconto (R$)</th>
                <th className="numerico">Valor (R$)</th>
              </tr>
            </thead>
            <tbody>
              {
                nota.itens.map ( ( item ) => (
                  <tr key={ item.codProduto }>
                    <td className="numerico">{ item.codProduto }</td>
                    <td><InfoBlock title={ item.produto }>{ item.produto }</InfoBlock></td>
                    <td>{ item.undProduto }</td>
                    <td className="numerico">{ item.quantidade }</td>
                    <td className="numerico">{ item.valorUnitario }</td>
                    <td className="numerico">{ item.desconto }</td>
                    <td className="numerico">{ item.valorProduto }</td>
                  </tr>
                ) )
              }
            </tbody>
          </Tabela>
        </TabelaWrapper>

        {/* Totais — calculados pelo Backend; frete, seguro e despesas vêm da compra */}
        <FormSecao>
          <FormCampo colunas={ 12 }>
            <h4>Totais</h4>
          </FormCampo>
        </FormSecao>

        <FormSecao>
          <FormCampo label="Total dos produtos (R$)" colunas={ 2.4 }>
            <input className="numerico" disabled readOnly value={ nota.totalProdutos } />
          </FormCampo>
          <FormCampo label="Frete (R$)" colunas={ 2.4 }>
            <input className="numerico" disabled readOnly value={ nota.frete } />
          </FormCampo>
          <FormCampo label="Seguro (R$)" colunas={ 2.4 }>
            <input className="numerico" disabled readOnly value={ nota.seguro } />
          </FormCampo>
          <FormCampo label="Outras despesas (R$)" colunas={ 2.4 }>
            <input className="numerico" disabled readOnly value={ nota.despesas } />
          </FormCampo>
          <FormCampo label="Total da nota (R$)" colunas={ 2.4 }>
            <input className="numerico" disabled readOnly value={ nota.vlrTotalNota } style={ { fontWeight: 600 } } />
          </FormCampo>
        </FormSecao>

        <FormSecao>
          <FormCampo colunas={ 12 }>
            <h4>Fatura</h4>
          </FormCampo>
        </FormSecao>

        {/* Fatura — parcelas da compra (RN023), somente leitura */}
        <FormSecao>
          <FormCampo label="Cód. Condição" colunas={ 1.5 }>
            <input className="numerico" disabled readOnly value={ nota.codCondDePag } />
          </FormCampo>
          <FormCampo label="Condição de pagamento" colunas={ 6 }>
            <input disabled readOnly value={ nota.condicaoPagamento } />
          </FormCampo>
        </FormSecao>

        <TabelaWrapper>
          <Tabela>
            <thead>
              <tr>
                <th className="numerico">Nº</th>
                <th>Vencimento</th>
                <th>Forma de pagamento</th>
                <th className="numerico">Valor (R$)</th>
              </tr>
            </thead>
            <tbody>
              {
                nota.parcelas.length === 0
                  ? (
                    <tr>
                      <td colSpan={ 4 }>Compra sem parcelas.</td>
                    </tr>
                  )
                  : nota.parcelas.map ( ( parcela ) => (
                    <tr key={ parcela.numParcela }>
                      <td className="numerico">{ parcela.numParcela }</td>
                      <td>{ formatarData ( parcela.dtVencimento ) }</td>
                      <td>{ parcela.formaDePag }</td>
                      <td className="numerico">{ parcela.valor }</td>
                    </tr>
                  ) )
              }
            </tbody>
          </Tabela>
        </TabelaWrapper>

        <FormSecao>
          <FormCampo label="Informações complementares" colunas={ 12 } htmlFor="infoCompl">
            <textarea id="infoCompl" value={ nota.infoCompl ?? '' } rows={ 2 } disabled readOnly />
          </FormCampo>
        </FormSecao>

        {
          ( cancelando || nota.justificativaCancelamento ) && (
            <FormSecao>
              <FormCampo
                label="Justificativa do cancelamento"
                obrigatorio={ cancelando }
                colunas={ 12 }
                htmlFor="justificativaCancelamento"
                erro={ errosCampo.justificativaCancelamento }
              >
                <input
                  id="justificativaCancelamento"
                  value={ justificativa }
                  onChange={ ( evento ) => setJustificativa ( evento.target.value ) }
                  maxLength={ 255 }
                  disabled={ !cancelando }
                  required={ cancelando }
                  autoFocus={ cancelando }
                />
              </FormCampo>
            </FormSecao>
          )
        }

        <FormAcoes>
          <Botao type="button" $variante="secundario" onClick={ onFechar }>
            Voltar
          </Botao>
          {
            cancelando && (
              <Botao type="submit" $variante="perigo" disabled={ enviando }>
                { enviando ? 'Cancelando…' : 'Confirmar cancelamento' }
              </Botao>
            )
          }
        </FormAcoes>
      </FormModal>

      {
        confirmandoSenha && (
          <ConfirmarSenhaModal
            titulo="Confirme sua identidade para cancelar a compra"
            onConfirmar={ () => { void ConfirmarCancelamento(); } }
            onCancelar={ () => setConfirmandoSenha ( false ) }
          />
        )
      }
    </>
  );
}
