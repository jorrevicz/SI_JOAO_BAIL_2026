import { useEffect, useState } from 'react';
import { CaixaSelecao } from '../../components/caixaSelecao';
import { ApiError } from '../../services/api';
import { vendasService, type VendaDetalhe } from '../../services/vendas';
import { transportadorasService } from '../../services/transportadoras';
import { veiculosService, type Veiculo } from '../../services/veiculos';
import { ConfirmarSenhaModal } from '../../components/confirmarSenha';
import { formatarData } from '../../utils/formatters';
import {
  FormModal,
  FormSecao,
  FormCampo,
  FormAcoes,
  Botao,
  TabelaWrapper,
  Tabela,
  Alerta,
} from './style';
import { InfoBlock } from '../../components/tabela/style';

export type ModoConsultaVenda = 'consulta' | 'cancelar';

interface Props {
  modo: ModoConsultaVenda;
  venda: VendaDetalhe;
  onConcluido: () => void;
  onFechar: () => void;
}

// Venda lançada (com a NF-e de saída), somente leitura; no modo cancelar pede a justificativa
// e a confirmação de identidade.
export default function VendaConsulta({ modo, venda, onConcluido, onFechar }: Props) {
  const cancelando = modo === 'cancelar';
  // Venda de serviços (faturamento da OS): NFS-e, sem transporte nem despesas.
  const ehServicos = venda.tipo === 'servicos';
  const [justificativa, setJustificativa] = useState(venda.justificativaCancelamento ?? '');
  const [confirmandoSenha, setConfirmandoSenha] = useState(false);
  const [erro, setErro] = useState('');
  const [erroJustificativa, setErroJustificativa] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [veiculo, setVeiculo] = useState<Veiculo | null>(null);

  // Veículo da transportadora da venda (o cadastro da transportadora guarda só `codVeiculo`),
  // como na consulta da nota de entrada.
  useEffect(() => {
    let ativo = true;

    if (venda.codTransp === null) {
      return;
    }

    transportadorasService
      .obter(venda.codTransp)
      .then((transportadora) =>
        transportadora.codVeiculo !== null ? veiculosService.obter(transportadora.codVeiculo) : null
      )
      .then((oVeiculo) => {
        if (ativo) {
          setVeiculo(oVeiculo);
        }
      })
      .catch((err) => {
        if (ativo) {
          setErro((err as Error).message);
        }
      });

    return () => {
      ativo = false;
    };
  }, [venda.codTransp]);

  const ConfirmarCancelamento = async () => {
    setConfirmandoSenha(false);
    setEnviando(true);
    setErro('');
    setErroJustificativa('');

    try {
      await vendasService.cancelar(venda, { justificativaCancelamento: justificativa });
      onConcluido();
    } catch (err) {
      if (err instanceof ApiError && err.erros) {
        setErroJustificativa(err.erros.justificativaCancelamento ?? '');
      } else {
        setErro((err as Error).message);
      }
    } finally {
      setEnviando(false);
    }
  };

  const campo = (rotulo: string, valor: string | number, colunas: number, numerico = false) => (
    <FormCampo label={rotulo} colunas={colunas}>
      <input className={numerico ? 'numerico' : undefined} disabled readOnly value={valor} />
    </FormCampo>
  );

  const titulo = (texto: string) => (
    <FormSecao>
      <FormCampo colunas={12}>
        <h4>{texto}</h4>
      </FormCampo>
    </FormSecao>
  );

  return (
    <>
      <FormModal
        titulo={
          cancelando
            ? 'Cancelar venda'
            : ehServicos
              ? 'Consultar venda de serviços (NFS-e)'
              : 'Consultar venda (nota fiscal)'
        }
        erro={erro}
        onFechar={onFechar}
        onSubmit={(evento) => {
          evento.preventDefault();
          setConfirmandoSenha(true);
        }}
      >
        <Alerta role="status">
          {venda.isActive ? 'Venda lançada.' : 'Venda cancelada.'}
          {venda.numOdS !== null && ` Faturamento da ordem de serviço ${venda.numOdS}.`}
          {cancelando &&
            ' Cancelar desativa a nota fiscal e as contas a receber e devolve os produtos ao estoque. Não é possível se alguma parcela já foi recebida.'}
          {cancelando && venda.numOdS !== null && ' A OS volta a ficar pendente de faturamento.'}
        </Alerta>

        {/* Mesma disposição da consulta da nota de entrada (NotasEntrada) */}
        {/* Documento — as mesmas chaves da venda */}
        <FormSecao>
          {campo('Modelo', venda.modelo, 1, true)}
          {campo('Série', venda.serie, 1, true)}
          {campo('Número', venda.numero, 2, true)}
        </FormSecao>

        {/* Datas da nota = emissão e saída da venda */}
        <FormSecao>
          {campo('Emissão', formatarData(venda.dtEmissao), 2.3)}
          {!ehServicos && campo('Saída', venda.dtSaida ? formatarData(venda.dtSaida) : '', 2.3)}
          {venda.numOdS !== null && campo('Ordem de serviço', venda.numOdS, 2, true)}
        </FormSecao>

        {titulo('Destinatário')}

        <FormSecao>
          {campo('Cód. Cliente', venda.codCliente, 1.5, true)}
          {campo('Nome Destinatário', venda.cliente, 6)}
        </FormSecao>

        {/* A NFS-e não tem transporte. */}
        {!ehServicos && titulo('Transportadora')}

        {ehServicos ? null : venda.codTransp === null ? (
          <FormSecao>
            {campo('Nome transportadora', '— (venda sem transportadora)', 4)}
            {campo('Frete por conta', venda.notaFiscal?.fretePorConta ?? '—', 2.3)}
          </FormSecao>
        ) : (
          <FormSecao>
            {campo('Cód. Transportadora', venda.codTransp, 1.5, true)}
            {campo('Razão social', venda.transportadora ?? '', 5)}
            {campo('Placa do veículo', veiculo?.placaVeiculo ?? '', 1.5)}
            {campo('Frete por conta', venda.notaFiscal?.fretePorConta ?? '—', 2.3)}
          </FormSecao>
        )}

        {/* Itens — preço e unidade vêm do cadastro do produto (ou da OS, no faturamento) */}
        {titulo(ehServicos ? 'Dados do Serviço' : 'Dados do Produto')}

        {ehServicos ? (
          <TabelaWrapper>
            <Tabela>
              <thead>
                <tr>
                  <th className="numerico">Código</th>
                  <th>Serviço</th>
                  <th className="numerico">Qtd.</th>
                  <th className="numerico">Valor unit. (R$)</th>
                  <th className="numerico">Valor (R$)</th>
                </tr>
              </thead>
              <tbody>
                {venda.servicos.map((item) => (
                  <tr key={item.codServico}>
                    <td className="numerico">{item.codServico}</td>
                    <td>
                      <InfoBlock title={item.servico}>{item.servico}</InfoBlock>
                    </td>
                    <td className="numerico">{item.quantidade}</td>
                    <td className="numerico">{item.valorUnitario}</td>
                    <td className="numerico">{item.valorTotal}</td>
                  </tr>
                ))}
              </tbody>
            </Tabela>
          </TabelaWrapper>
        ) : (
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
                {venda.itens.map((item) => (
                  <tr key={item.codProduto}>
                    <td className="numerico">{item.codProduto}</td>
                    <td>
                      <InfoBlock title={item.produto}>{item.produto}</InfoBlock>
                    </td>
                    <td>{item.unidade}</td>
                    <td className="numerico">{item.quantidade}</td>
                    <td className="numerico">{item.valorUnitario}</td>
                    <td className="numerico">{item.desconto}</td>
                    <td className="numerico">{item.valorLiquido}</td>
                  </tr>
                ))}
              </tbody>
            </Tabela>
          </TabelaWrapper>
        )}

        {/* Totais — calculados pelo Backend */}
        {titulo('Totais')}

        <FormSecao>
          {!ehServicos && campo('Total dos produtos (R$)', venda.totalProdutos, 2.4, true)}
          {!ehServicos && campo('Frete (R$)', venda.frete, 2.4, true)}
          {!ehServicos && campo('Seguro (R$)', venda.seguro, 2.4, true)}
          {!ehServicos && campo('Outras despesas (R$)', venda.despesas, 2.4, true)}
          <FormCampo label="Total da nota (R$)" colunas={2.4}>
            <input
              className="numerico"
              disabled
              readOnly
              value={venda.vlrTotal}
              style={{ fontWeight: 600 }}
            />
          </FormCampo>
        </FormSecao>

        {titulo('Fatura')}

        {/* Fatura — parcelas da venda, somente leitura */}
        <FormSecao>
          {campo('Cód. Condição', venda.codCondDePag, 1.5, true)}
          {campo('Condição de pagamento', venda.condicaoPagamento ?? '', 6)}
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
              {venda.parcelas.length === 0 ? (
                <tr>
                  <td colSpan={4}>Venda sem parcelas.</td>
                </tr>
              ) : (
                venda.parcelas.map((parcela) => (
                  <tr key={parcela.numParcela}>
                    <td className="numerico">{parcela.numParcela}</td>
                    <td>{formatarData(parcela.dtVencimento)}</td>
                    <td>
                      <InfoBlock title={parcela.formaDePag}>{parcela.formaDePag}</InfoBlock>
                    </td>
                    <td className="numerico">{parcela.valor}</td>
                  </tr>
                ))
              )}
            </tbody>
          </Tabela>
        </TabelaWrapper>

        <FormSecao>
          <FormCampo label="Informações complementares" colunas={12} htmlFor="infoCompl">
            <textarea
              id="infoCompl"
              value={(ehServicos ? venda.notaServico : venda.notaFiscal)?.infoCompl ?? ''}
              rows={2}
              disabled
              readOnly
            />
          </FormCampo>
        </FormSecao>

        {(cancelando || venda.justificativaCancelamento) && (
          <FormSecao>
            <FormCampo
              label="Justificativa do cancelamento"
              obrigatorio={cancelando}
              colunas={12}
              htmlFor="justificativaCancelamento"
              erro={erroJustificativa}
            >
              <input
                id="justificativaCancelamento"
                value={justificativa}
                onChange={(evento) => setJustificativa(evento.target.value.toUpperCase())}
                maxLength={255}
                disabled={!cancelando}
                required={cancelando}
                autoFocus={cancelando}
              />
            </FormCampo>
          </FormSecao>
        )}

        <FormSecao>
          <FormCampo label="Status" colunas={2}>
            <CaixaSelecao value={venda.isActive} onChange={() => undefined} desabilitado />
          </FormCampo>
        </FormSecao>

        <FormAcoes>
          <Botao type="button" $variante="secundario" onClick={onFechar}>
            Voltar
          </Botao>
          {cancelando && (
            <Botao type="submit" $variante="perigo" disabled={enviando}>
              {enviando ? 'Cancelando…' : 'Confirmar cancelamento'}
            </Botao>
          )}
        </FormAcoes>
      </FormModal>

      {confirmandoSenha && (
        <ConfirmarSenhaModal
          titulo="Confirme sua identidade para cancelar a venda"
          onConfirmar={() => {
            void ConfirmarCancelamento();
          }}
          onCancelar={() => setConfirmandoSenha(false)}
        />
      )}
    </>
  );
}
