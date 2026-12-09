import { useState } from 'react';
import { ApiError } from '../../services/api';
import { pecasService, type Peca, type CreatePecaInput } from '../../services/pecas';
import { FormModal, FormSecao, FormCampo, FormAcoes, Botao } from './style';
import { CaixaSelecao } from '../../components/caixaSelecao';
import { CampoConsulta } from '../../components/campoConsulta';
import { useCampoConsulta } from '../../hooks/campoConsulta';
import { produtosService } from '../../services/produtos';
import { ProdutoConsulta } from '../produtos/ProdutoConsulta';

interface Props {
  inicial: Partial<Peca>;
  onSalvo: (salvo: Peca) => void;
  onCancelar: () => void;
}

export default function PecaForm({ inicial, onSalvo, onCancelar }: Props) {
  const [form, setForm] = useState<Omit<CreatePecaInput, 'codProduto'>>({
    peca: inicial.peca ?? '',
    isActive: inicial.isActive ?? true,
  });
  // Produto vendido (com estoque e NF-e) quando a peça é faturada pela OS.
  const campoProduto = useCampoConsulta({
    codigoInicial: inicial.codProduto,
    buscar: produtosService.obter,
    codigoDe: (entidade) => entidade.codProd,
    descricaoDe: (entidade) => entidade.produto,
  });
  const [erro, setErro] = useState('');
  const [errosCampo, setErrosCampo] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);

  const editando = !!inicial.codPeca;

  const submit = async (evento: React.SyntheticEvent) => {
    evento.preventDefault();
    setSalvando(true);
    setErro('');
    setErrosCampo({});

    if (!(await campoProduto.validar())) {
      setSalvando(false);
      return;
    }

    const dados: CreatePecaInput = { ...form, codProduto: campoProduto.codigo };

    try {
      if (editando) {
        onSalvo(await pecasService.atualizar(inicial.codPeca!, dados));
      } else {
        onSalvo(await pecasService.criar(dados));
      }
    } catch (err) {
      if (err instanceof ApiError && err.erros) {
        setErrosCampo(err.erros);
      } else {
        setErro((err as Error).message);
      }
    } finally {
      setSalvando(false);
    }
  };

  return (
    <FormModal
      titulo={editando ? 'Editar peça' : 'Nova peça'}
      erro={erro}
      onFechar={onCancelar}
      onSubmit={submit}
    >
      <FormSecao>
        <FormCampo label="Peça" obrigatorio colunas={9} htmlFor="peca" erro={errosCampo.peca}>
          <input
            id="peca"
            value={form.peca}
            onChange={(evento) => setForm({ ...form, peca: evento.target.value.toUpperCase() })}
            maxLength={20}
            placeholder="Ex.: Fonte ATX 500W"
            required
            autoFocus
          />
        </FormCampo>
      </FormSecao>

      <FormSecao>
        <CampoConsulta
          campo={campoProduto}
          Consulta={ProdutoConsulta}
          rotulo="Produtos"
          rotuloCodigo="Código do produto"
          rotuloNome="Produto vinculado"
          obrigatorio
          erroApi={errosCampo.codProduto}
          colunas={[2, 1, 6]}
        />
      </FormSecao>

      <FormSecao>
        <FormCampo label="Status" colunas={3}>
          <CaixaSelecao
            value={form.isActive}
            onChange={(evento) => setForm({ ...form, isActive: evento })}
          />
        </FormCampo>
      </FormSecao>

      <FormAcoes>
        <Botao type="button" $variante="secundario" onClick={onCancelar}>
          Cancelar
        </Botao>
        <Botao type="submit" disabled={salvando}>
          {salvando ? 'Salvando…' : 'Salvar'}
        </Botao>
      </FormAcoes>
    </FormModal>
  );
}
