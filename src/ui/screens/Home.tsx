/** Painel da carreira: próximo jogo, situação do atleta, tabela e notícias. */
import { useState } from 'react';
import { fixtureOf, nextFixture, roundDate } from '../../career/calendar';
import { isStarter } from '../../career/contracts';
import { xpForLevel } from '../../career/growth';
import { kickoffOf, matchday } from '../../career/matchday';
import { goalStatus } from '../../career/objectives';
import { finishRound, simulateMatch, unavailable } from '../../career/season';
import { heroName } from '../../career/squads';
import { computeTable, heroOverall } from '../../career/table';
import type { CareerState } from '../../career/types';
import { fmtFullDate, fmtInt, fmtOrdinal, plural } from '../../core/format';
import { POSITIONS } from '../../data/attributes';
import { getClub, isDerby } from '../../data/clubs';
import { MatchSession } from '../../match/session';
import { useCareer, useGame } from '../../store/game';
import { go } from '../../store/nav';
import { useSession } from '../../store/session';
import { CareerFrame } from '../career/Frame';
import { GoalProgress, LeagueTable, NewsList, ObjectiveList } from '../career/parts';
import { Button, Gauge, Modal, Placa } from '../kit';
import { Crest } from '../pixel/Crest';
import { Icon, type IconName } from '../pixel/Icon';
import { HeroWindow } from '../shell/HeroWindow';

/** Entra em campo na próxima partida do calendário. */
function play(c: CareerState) {
  const { config, venue } = matchday(c);
  useSession.getState().begin(new MatchSession(config, venue), 'partida');
  go('partida');
}

function simulate() {
  useGame.getState().update((c) => finishRound(c, simulateMatch(c)));
  go('resultado');
}

function condition(c: CareerState): { icon: IconName; text: string; tone: string } {
  if (c.injured) return { icon: 'cruz', tone: 'ruim', text: `${c.injured.label}: fora por ${plural(c.injured.rounds, 'rodada', 'rodadas')}` };
  if (c.suspended) return { icon: 'cartao', tone: 'ruim', text: 'Suspenso: você cumpre gancho nesta rodada' };
  if (isStarter(c)) return { icon: 'check', tone: 'boa', text: 'Você começa jogando' };
  return { icon: 'camisa', tone: 'alerta', text: 'Você começa no banco e entra no segundo tempo' };
}

function NextMatch({ c }: { c: CareerState }) {
  const [sure, setSure] = useState(false);
  const f = nextFixture(c)!;
  const { season, round } = c.league;
  const date = roundDate(season, round);
  const out = unavailable(c);
  const state = condition(c);
  const table = computeTable(c.league);
  const team = (id: string) => {
    const club = getClub(id);
    return (
      <span className="next__team">
        <Crest club={club} size={54} />
        <b>{club.name}</b>
        <small>{round > 0 ? `${fmtOrdinal(table.find((r) => r.clubId === id)!.pos)} lugar` : `Força ${Math.round(c.clubs[id].strength)}`}</small>
      </span>
    );
  };
  return (
    <section className="placa placa--ink next" aria-label="Próximo jogo">
      <header className="next__head">
        <h1 className="display">{round + 1}ª rodada</h1>
        {isDerby(f.home, f.away) && <span className="pill pill--alerta">Clássico</span>}
        <p>{fmtFullDate(date)}, {kickoffOf(season, round, f).hour}. {getClub(f.home).stadium.name}.</p>
      </header>
      <div className="next__teams">{team(f.home)}<i>x</i>{team(f.away)}</div>
      <p className={`next__state next__state--${state.tone}`}><Icon name={state.icon} size={18} /> {state.text}</p>
      {!out && <ObjectiveList items={c.objectives} />}
      {out ? (
        <Button variant="main" size="big" icon="rapido" wide sfx="confirma" onClick={simulate}>Acompanhar a rodada</Button>
      ) : (
        <div className="row">
          <Button variant="main" size="big" icon="play" className="grow" sfx="confirma" onClick={() => play(c)}>Jogar</Button>
          <Button icon="rapido" onClick={() => setSure(true)}>Simular</Button>
        </div>
      )}
      {sure && (
        <Modal title="Simular a partida?" onClose={() => setSure(false)}>
          <p>O resultado sai pela estatística, sem você em campo, e a experiência ganha cai para 60%.</p>
          <div className="row row--wrap modal__actions">
            <Button variant="main" icon="rapido" sfx="confirma" onClick={simulate}>Simular</Button>
            <Button icon="play" onClick={() => play(c)}>Prefiro jogar</Button>
          </div>
        </Modal>
      )}
    </section>
  );
}

const coachSays = (trust: number, starter: boolean) =>
  trust >= 80 ? 'Meu time começa por você.'
  : trust >= 60 ? 'Gosto do que estou vendo.'
  : starter ? 'Você está jogando, agora se firme.'
  : trust >= 40 ? 'Continue treinando. Sua hora está perto.'
  : 'Preciso ver muito mais de você.';

/** Cinco linhas da tabela em volta do clube. */
function around(c: CareerState, clubId: string) {
  const rows = computeTable(c.league);
  const at = rows.findIndex((r) => r.clubId === clubId);
  const from = Math.max(0, Math.min(rows.length - 5, at - 2));
  return rows.slice(from, from + 5);
}

export function Home() {
  const c = useCareer();
  const clubId = c.contract!.clubId;
  const need = xpForLevel(c.level);
  const last = c.league.round > 0 ? fixtureOf(c.league, c.league.round - 1, clubId) : undefined;
  return (
    <CareerFrame className="home">
      <div className="home__left">
        {c.seasonEnd ? (
          <section className="placa placa--canario next">
            <h1 className="display">Fim de {c.seasonEnd.season}</h1>
            <p>O campeonato acabou com o seu time em {fmtOrdinal(c.seasonEnd.position)} lugar. Veja os prêmios e prepare o ano que vem.</p>
            <Button variant="ink" size="big" icon="trofeu" wide onClick={() => go('temporada')}>Balanço da temporada</Button>
          </section>
        ) : <NextMatch c={c} />}
        <Placa title="Metas da temporada" icon="trofeu">
          <ul className="aims">{c.seasonGoals.map((g) => <GoalProgress key={g.id} goal={g} status={goalStatus(c, g)} />)}</ul>
        </Placa>
      </div>

      <div className="hero-col home__hero">
        <HeroWindow label={`${heroName(c.hero)} no vestiário`} />
        <div className="nameplate">
          <span className="ovr" title="Geral">{heroOverall(c)}</span>
          <div className="grow">
            <h2 className="display">{heroName(c.hero)}</h2>
            <Gauge label={`${POSITIONS[c.hero.identity.position].label}, nível ${c.level}`} value={c.xp} max={need} text={`${c.xp} de ${need} XP`} tone="var(--canario)" thin />
          </div>
          {c.points > 0 && <Button variant="main" size="small" icon="mais" onClick={() => go('jogador')}>Evoluir ({c.points})</Button>}
        </div>
      </div>

      <div className="home__right">
        <Placa title="Situação" icon="prancheta" className="stack stack--tight">
          <Gauge label={`Confiança de ${c.clubs[clubId].coach}`} value={c.coachTrust} thin />
          <p className="quote">{coachSays(c.coachTrust, isStarter(c))}</p>
          <div className="pair">
            <Gauge label="Moral" value={c.morale} count={7} thin />
            <Gauge label="Energia" value={c.energy} text={`${Math.round(c.energy)}%`} count={7} thin />
            <Gauge label="Reputação" value={c.reputation} tone="var(--anil)" count={7} thin />
            <p className="fans"><span>Torcida</span><b>{fmtInt(c.fans)}</b></p>
          </div>
        </Placa>
        <Placa
          title="Classificação"
          icon="trofeu"
          aside={last?.score && <small className="label">{getClub(last.home).short} {last.score[0]} x {last.score[1]} {getClub(last.away).short}</small>}
        >
          <LeagueTable rows={around(c, clubId)} mine={clubId} short />
        </Placa>
        <Placa title="Notícias" icon="jornal" className="home__news">
          <NewsList items={c.news.slice(0, 14)} />
        </Placa>
      </div>
    </CareerFrame>
  );
}
