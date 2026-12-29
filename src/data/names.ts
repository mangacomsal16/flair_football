/** Nomes fictícios para elencos, treinadores e olheiros. */
import type { Rng } from '../core/rng';

const FIRST = [
  'Adauto', 'Benício', 'Breno', 'Caíque', 'Cauã', 'Ciro', 'Davi', 'Dário', 'Elias', 'Enzo', 'Erick', 'Fabrício', 'Gael',
  'Geovane', 'Heitor', 'Iago', 'Ítalo', 'Jair', 'Jonas', 'Josué', 'Kauê', 'Kléber', 'Leandro', 'Luan', 'Márcio', 'Miguel',
  'Murilo', 'Nícolas', 'Otacílio', 'Pietro', 'Ramon', 'Renan', 'Ruan', 'Samuel', 'Tales', 'Ubiratan', 'Vicente', 'Wallace',
  'Wesley', 'Xande', 'Yago', 'Zaqueu', 'Amauri', 'Dirceu', 'Everaldo', 'Gilmar', 'Jurandir', 'Laércio', 'Osvaldo', 'Valmir',
];

const LAST = [
  'Quintanilha', 'Sampaio', 'Brandão', 'Peixoto', 'Vasques', 'Queiroga', 'Cordeiro', 'Figueira', 'Albernaz', 'Bittencourt',
  'Valadares', 'Cascardo', 'Penteado', 'Caldeira', 'Rezende', 'Villar', 'Serrano', 'Toledo', 'Macedo', 'Paranhos', 'Guerra',
  'Lacerda', 'Vidigal', 'Prado', 'Fontoura', 'Sertão', 'Medrado', 'Bonfim', 'Aragão', 'Pantoja', 'Sarmento', 'Quaresma',
  'Assunção', 'Botelho', 'Cavalcante', 'Drumond', 'Falqueto', 'Garrido', 'Holanda', 'Lobato', 'Mourão', 'Nóbrega', 'Pessanha',
  'Rebouças', 'Salgueiro', 'Teles', 'Uchôa', 'Vilhena', 'Xavante', 'Zanetto',
];

const NICK = [
  'Bié', 'Tico', 'Zeca', 'Nando', 'Juca', 'Pipoca', 'Canjica', 'Buiú', 'Faísca', 'Trovão', 'Mineirinho', 'Paraíba',
  'Baianinho', 'Cajá', 'Tainha', 'Grilo', 'Sabiá', 'Caju', 'Batata', 'Foguete', 'Toco', 'Magrão', 'Pingo', 'Palito',
  'Esquerdinha', 'Marreta', 'Ligeirinho', 'Doutor', 'Coruja', 'Bolacha', 'Tuca', 'Neco', 'Lico', 'Teco', 'Bira', 'Dedé Sul',
  'Zóio', 'Chumbinho', 'Biro', 'Vaguinho', 'Cebola', 'Farofa', 'Mandioca', 'Pitoco', 'Rapadura', 'Tijolo',
];

const NICK_GK = ['Muralha', 'Paredão', 'Coruja', 'Portão', 'Tranca', 'Cadeado', 'Barreira', 'Gavião'];

const SOUTH = [
  'Ezequiel Barrientos', 'Facundo Ledesma', 'Matías Orellana', 'Joaquín Ferreyra', 'Rodrigo Aquino', 'Santiago Villalba',
  'Tomás Echeverri', 'Nahuel Cabrera', 'Cristian Mosqueda', 'Damián Olivera', 'Brayan Cuesta', 'Iván Sepúlveda',
  'Lautaro Benegas', 'Agustín Pereyra', 'Jhon Mosquera', 'Fabián Cardozo',
];

const COACH = [
  'Tarcísio Melgaço', 'Osmar Vilaça', 'Dorival Quintela', 'Abelardo Rangel', 'Rubens Castilho', 'Hernán Bustamante',
  'Celso Damasceno', 'Vanderlei Portela', 'Joaquim Sardinha', 'Marcelo Trindade', 'Renê Assis', 'Ariovaldo Pimenta',
];

/** Nome de camisa único dentro do conjunto informado. */
export function makePlayerName(rng: Rng, used: Set<string>, keeper: boolean): string {
  for (let i = 0; i < 60; i++) {
    const r = rng.next();
    let name: string;
    if (keeper && r < 0.3) name = rng.pick(NICK_GK);
    else if (r < 0.22) name = rng.pick(NICK);
    else if (r < 0.34) name = rng.pick(SOUTH);
    else name = `${rng.pick(FIRST)} ${rng.pick(LAST)}`;
    if (!used.has(name)) {
      used.add(name);
      return name;
    }
  }
  const name = `${rng.pick(FIRST)} ${rng.pick(LAST)} ${used.size}`;
  used.add(name);
  return name;
}

export const coachName = (rng: Rng) => rng.pick(COACH);

/** Nome curto para placar e narração: "Breno Toledo" vira "B. Toledo" quando longo. */
export function shortName(name: string): string {
  if (name.length <= 13) return name;
  const parts = name.split(' ');
  return parts.length > 1 ? `${parts[0][0]}. ${parts[parts.length - 1]}` : name.slice(0, 13);
}

export const RANDOM_FIRST = ['João', 'Pedro', 'Rafael', 'Lucas', 'Mateus', 'Thiago', 'Bruno', 'Felipe', 'André', 'Caio', 'Daniel', 'Vitor', 'Igor', 'Leonardo'];
export const RANDOM_LAST = ['Ferreira', 'Azevedo', 'Monteiro', 'Rocha', 'Barros', 'Campos', 'Duarte', 'Farias', 'Leal', 'Maia', 'Pires', 'Siqueira', 'Vargas', 'Braga'];
export const RANDOM_NICK = ['Raio', 'Tigrão', 'Canhota', 'Xodó', 'Pelica', 'Bala', 'Cometa', 'Joia', 'Relâmpago', 'Mágico', 'Pixel', 'Craque'];
