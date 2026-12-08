import { useState } from 'react';
import { produtosService } from '../../services/produtos';
import { CampoConsulta } from '../../components/campoConsulta';
import { useCampoConsulta } from '../../hooks/campoConsulta';
import { ProdutoConsulta } from '../produtos/ProdutoConsulta';
import { FormSecao, FormCampo, Botao } from './style';

export interface ItemVendaLocal {
  codProduto: number;
  produto: string;
  unidade: string;
  quantidade: string;
  desconto: string;
}

interface Props {
  codigosNaLista: number[];
  onAdicionar: (item: ItemVendaLocal) => void;
  desabilitado?: boolean;
}

export function VendaItemForm({ codigosNaLista, onAdicionar, desabilitado = false }: Props) {
  const campoProduto = useCampoConsulta({
    codigoInicial: null,
    buscar: produtosService.obter,
    codigoDe: (produto) => produto.codProd,
    descricaoDe: (produto) => produto.produto,
  });
  const [quantidade, setQuantidade] = useState('1');
  const [desconto, setDesconto] = useState('');
  const [erroProduto, setErroProduto] = useState('');

  const escolhido = campoProduto.entidade;

  const HandleAdicionar = async () => {
    if (desabilitado) {
      return;
    }

    if (!campoProduto.codigo) {
      setErroProduto('Selecione um produto.');
      return;
    }

    const produto = await campoProduto.resolver();

    if (!produto) {
      setErroProduto('');
      return;
    }

    if (codigosNaLista.includes(produto.codProd)) {
      setErroProduto('Este produto já está na venda; remova-o para lançar de novo.');
      return;
    }

    if (!Number(produto.precoVenda)) {
      setErroProduto('Este produto não tem preço de venda cadastrado.');
      return;
    }

    setErroProduto('');
    onAdicionar({
      codProduto: produto.codProd,
      produto: produto.produto,
      unidade: produto.undProduto ?? '',
      quantidade,
      desconto: desconto || '0',
    });

    campoProduto.digitar('');
    setQuantidade('1');
    setDesconto('');
  };

  return (
    <>
      <FormSecao>
        <CampoConsulta
          campo={campoProduto}
          Consulta={ProdutoConsulta}
          rotulo="Produto"
          rotuloCodigo="Código do produto"
          rotuloNome="Descrição do produto"
          obrigatorio
          erroApi={erroProduto}
          colunas={[2, 1, 3]}
          desabilitado={desabilitado}
        />

        {/* O preço é o do cadastro e não pode ser alterado na venda. */}
        <FormCampo label="Preço de venda (R$)" colunas={2} htmlFor="itemPreco">
          <input
            className="numerico"
            id="itemPreco"
            value={escolhido?.precoVenda ?? ''}
            disabled
            readOnly
          />
        </FormCampo>

        <FormCampo label="Quantidade" obrigatorio colunas={2} htmlFor="itemQuantidade">
          <input
            id="itemQuantidade"
            type="number"
            min="1"
            step="1"
            value={quantidade}
            onChange={(evento) => setQuantidade(evento.target.value)}
            disabled={desabilitado}
          />
        </FormCampo>

        <FormCampo label="Desconto por unidade (R$)" colunas={2} htmlFor="itemDesconto">
          <input
            id="itemDesconto"
            type="number"
            min="0"
            step="0.01"
            value={desconto}
            onChange={(evento) => setDesconto(evento.target.value)}
            placeholder="0.00"
            disabled={desabilitado}
          />
        </FormCampo>
      </FormSecao>

      <FormSecao>
        <FormCampo colunas={12}>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Botao
              type="button"
              disabled={desabilitado}
              onClick={() => {
                void HandleAdicionar();
              }}
            >
              Adicionar
            </Botao>
          </div>
        </FormCampo>
      </FormSecao>
    </>
  );
}
