// Nome do cargo sem acentos, espaços nas pontas nem diferença de maiúsculas — "Técnico",
// "TÉCNICO" e "tecnico" são o mesmo cargo. Mesma regra da TecnicoConsulta do Frontend.
export const NomeCargoNormalizado = (nome: string) =>
  nome.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

// Só funcionários com cargo Técnico podem ser responsáveis pela execução de um serviço da OS.
export const EhCargoTecnico = (nome: string) => NomeCargoNormalizado(nome) === 'tecnico';
