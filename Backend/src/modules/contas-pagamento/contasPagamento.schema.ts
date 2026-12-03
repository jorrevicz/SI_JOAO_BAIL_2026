import { z } from "zod";
import
{
    documentoFiscalSchema,
    CampoDataDia,
    vencimentoDocumentoFiscalSchema,
    HojeLocalDia,
} from '../../shared/documento-fiscal/documentoFiscal.schema';

// A conta pode nascer em aberto (`dtBaixa` opcional; `valorBaixa` é sempre calculado pelo
// Backend como o valor total da conta). Não há edição avulsa. Também não há cancelamento avulso — a conta só é desativada junto com a compra
// cancelada do mesmo documento (ver `CancelarContasDaCompra`).
// Chave natural da conta: o documento (número, modelo, série) mais o fornecedor e a parcela.
export const chaveContaAPagarSchema = z.object
(
    {
        ...documentoFiscalSchema.shape,
        parcela: z
            .coerce.number ( { message: "O código da parcela deve ser um número."})
            .int()
            .positive(),
        codFornecedor: z
            .coerce.number( { message: "O código do fornecedor deve ser um número."})
            .int()
            .positive(),
    }
);

export type ChaveContaAPagar = z.infer < typeof chaveContaAPagarSchema >;

// A baixa registra um pagamento já feito: a data não pode ser posterior a hoje.
const campoDataBaixa = CampoDataDia ( "A data da baixa é inválida" )
    .refine ( ( dtBaixa ) => dtBaixa <= HojeLocalDia(), "A data da baixa não pode ser futura." );

const camposContaAPagar = {
    ...chaveContaAPagarSchema.shape,
    ...vencimentoDocumentoFiscalSchema.shape,
    codFormaDePag: z
        .coerce.number ( { message: "O código da forma de pagamento deve ser um número."})
        .int()
        .positive(),
    juro: z
        .coerce.string ( { message: "O valor do juro deve ser uma string decimal."})
        .regex ( /^[0-9]+\.[0-9]{2}$/, "O valor do juro deve ser um decimal e positivo." ),
    desconto: z
        .coerce.string ( { message: "O valor do desconto deve ser uma string decimal."})
        .regex ( /^[0-9]+\.[0-9]{2}$/, "O valor do desconto deve ser um decimal e positivo." ),
    multa: z
        .coerce.string ( { message: "O valor da multa deve ser uma string decimal."})
        .regex ( /^[0-9]+\.[0-9]{2}$/, "O valor da multa deve ser um decimal e positivo." ),
    valor: z
        .coerce.string ( { message: "O valor da conta deve ser uma string decimal."})
        .regex ( /^[0-9]+\.[0-9]{2}$/, "O valor da conta deve ser um decimal e positivo." )
        .refine ( ( valor ) => !/^[0-9]+\.[0-9]{2}$/.test ( valor ) || Number ( valor ) > 0, "O valor da conta deve ser maior que zero." ),
    // Opcional: a conta pode nascer em aberto (ex.: gerada pela compra) e a data da baixa
    // é registrada depois. O `valorBaixa` não é informado — o Backend o grava como o valor
    // total da conta (valor + juro + multa − desconto).
    dtBaixa: campoDataBaixa
        .nullish(),
    isActive: z
        .boolean()
        .default ( true )
};

export const createContasAPagarSchema = z
    .object ( camposContaAPagar );

// Baixa de uma conta em aberto: só a data da baixa — o valor da baixa já foi gravado na
// criação como o valor total da conta.
export const baixarContaAPagarSchema = z.object
(
    {
        dtBaixa: campoDataBaixa,
    }
);

export type BaixarContaAPagarInput = z.infer < typeof baixarContaAPagarSchema >;

// Prévia do valor total (valor + juro + multa − desconto): só os campos que entram na conta.
export const calcularTotalContaSchema = z.object
(
    {
        valor:    camposContaAPagar.valor,
        juro:     camposContaAPagar.juro,
        multa:    camposContaAPagar.multa,
        desconto: camposContaAPagar.desconto,
    }
);

export type CreateContasAPAgarInput = z.infer < typeof createContasAPagarSchema >;