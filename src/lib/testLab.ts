// Espaço de testes do administrador: uma empresa só dele para criar clientes, contratos e agenda
// sem encostar nos dados de nenhum cliente real. Fica fora das listas e do mapa do painel admin.
export const LAB_NAME = 'Laboratório FestCore (teste)';
export const LAB_SLUG_PREFIX = 'laboratorio-festcore';
export const isLabSlug = (slug?: string | null) => !!slug && slug.startsWith(LAB_SLUG_PREFIX);
