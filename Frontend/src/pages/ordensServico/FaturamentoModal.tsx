import { useEffect, useState } from 'react';
import {
  ordensServicoService,
  type PreviaFaturamento,
  type TipoFaturamento,
} from '../../services/ordensServico';
import { vendasService, type VendaDetalhe } from '../../services/vendas';
import VendaConsulta from '../vendas/VendaConsulta';
import FaturarGrupoForm from './FaturarGrupoForm';
import { FormModal, FormSecao, FormCampo, FormAcoes, Botao, Alerta } from './style';

interface Props {
  numOdS: number;
  onFechar: () => void;
  // Chamado depois de cada faturamento, para a listagem refletir a nova situação.
  onFaturado: () => void;
}

const GRUPOS: { tipo: TipoFaturamento; titulo: string; documento: string }[] = [
  { tipo: 'pecas', titulo: 'Peças substituídas', documento: 'NF-e de saída' },
  { tipo: 'servicos', titulo: 'Serviços executados', documento: 'NFS-e' },
];

/**
 * Faturamento da OS pelo módulo de Vendas: cada grupo (peças e serviços) vira uma venda
 * própria, com nota e contas a receber. Mostra o total de cada grupo e, conforme o caso, a
 * venda já gerada (consulta) ou o botão para faturá-lo. Quando todos os grupos com itens
 * estão faturados, a OS fica "Faturada".
 */
export default function FaturamentoModal({ numOdS, onFechar, onFaturado }: Props) {
  const [previa, setPrevia] = useState<PreviaFaturamento | null>(null);
  const [faturando, setFaturando] = useState<TipoFaturamento | null>(null);
  const [consultando, setConsultando] = useState<VendaDetalhe | null>(null);
  const [erro, setErro] = useState('');

  const carregar = () =>
    ordensServicoService
      .previaFaturamento(numOdS)
      .then(setPrevia)
      .catch((err: Error) => setErro(err.message));

  useEffect(() => {
    void carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [numOdS]);

  const consultarVenda = async (tipo: TipoFaturamento) => {
    const venda = previa?.[tipo].venda;

    if (!venda) {
      return;
    }

    try {
      setConsultando(await vendasService.obter(venda));
    } catch (err) {
      setErro((err as Error).message);
    }
  };

  return (
    <>
      <FormModal
        titulo={`Faturar ordem de serviço ${numOdS}`}
        erro={erro}
        onFechar={onFechar}
        onSubmit={(evento) => evento.preventDefault()}
      >
        {!previa && !erro && <Alerta role="status">Carregando…</Alerta>}

        {previa && (
          <>
            <FormSecao>
              <FormCampo label="Código do cliente" colunas={2}>
                <input className="numerico" value={previa.codCliente} disabled readOnly />
              </FormCampo>
              <FormCampo label="Cliente" colunas={6}>
                <input value={previa.cliente ?? ''} disabled readOnly />
              </FormCampo>
              <FormCampo label="Situação da OS" colunas={4}>
                <input value={previa.situacao} disabled readOnly />
              </FormCampo>
            </FormSecao>

            {GRUPOS.map(({ tipo, titulo, documento }) => {
              const grupo = previa[tipo];
              const vazio = grupo.itens.length === 0;

              return (
                <FormSecao key={tipo}>
                  <FormCampo label={titulo} colunas={3}>
                    <input value={`${grupo.itens.length} item(ns)`} disabled readOnly />
                  </FormCampo>
                  <FormCampo label="Total (R$)" colunas={2}>
                    <input className="numerico" value={grupo.total} disabled readOnly />
                  </FormCampo>
                  <FormCampo label={documento} colunas={4}>
                    <input
                      value={
                        vazio
                          ? 'Nada a faturar'
                          : grupo.venda
                            ? `Faturado — ${grupo.venda.modelo}/${grupo.venda.serie}/${grupo.venda.numero}`
                            : 'Pendente'
                      }
                      disabled
                      readOnly
                    />
                  </FormCampo>
                  <FormCampo label="Ação" colunas={3}>
                    {grupo.venda ? (
                      <Botao
                        type="button"
                        $variante="secundario"
                        onClick={() => void consultarVenda(tipo)}
                      >
                        Consultar venda
                      </Botao>
                    ) : (
                      // Grupo sem nada feito na OS (sem serviço ou peça lançados): sem ação.
                      !vazio && (
                        <Botao type="button" onClick={() => setFaturando(tipo)}>
                          Confirmar
                        </Botao>
                      )
                    )}
                  </FormCampo>
                </FormSecao>
              );
            })}
          </>
        )}

        <FormAcoes>
          <Botao type="button" $variante="secundario" onClick={onFechar}>
            Voltar
          </Botao>
        </FormAcoes>
      </FormModal>

      {faturando && previa && (
        <FaturarGrupoForm
          previa={previa}
          tipo={faturando}
          onConcluido={() => {
            setFaturando(null);
            void carregar();
            onFaturado();
          }}
          onFechar={() => setFaturando(null)}
        />
      )}

      {consultando && (
        <VendaConsulta
          modo="consulta"
          venda={consultando}
          onConcluido={() => setConsultando(null)}
          onFechar={() => setConsultando(null)}
        />
      )}
    </>
  );
}
