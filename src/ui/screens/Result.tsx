/** Resultado da partida: súmula, atuação, experiência e o que mudou na carreira. */
import { useEffect, useMemo, useState } from 'react';
import { xpForLevel } from '../../career/growth';
import { heroName, pickKits } from '../../career/squads';
import type { CareerState, MatchReport, MatchReward } from '../../career/types';
import { fmtMoney, fmtOrdinal, fmtRating, plural } from '../../core/format';
import { getClub } from '../../data/clubs';
import { sound } from '../../audio/sound';
import { useCareer, useGame } from '../../store/game';
import { go } from '../../store/nav';
import { useStage } from '../../store/stage';
import { InterviewBox, signed } from '../career/Interview';
import { Button, Gauge, Placa, RatingBadge } from '../kit';
import { Crest } from '../pixel/Crest';
import { Icon, type IconName } from '../pixel/Icon';
import { GoalList, ScoreBoard, TeamStatsTable } from '../match/Sheet';
import { useBackdrop, useHeroSpec } from '../shell/backdrop';
import { HeroWindow } from '../shell/HeroWindow';

function Delta({ icon, label, value, text }: { icon: IconName; label: string; value: number; text: string }) {
  return (
    <li className={value > 0 ? 'delta delta--up' : value < 0 ? 'delta delta--down' : 'delta'}>
      <Icon name={icon} size={16} />
      <span>{label}</span>
      <b>{text}</b>
    </li>
  );
}

function RoundScores({ c, report }: { c: CareerState; report: MatchReport }) {
  return (
    <ul className="scores">
      {c.league.rounds[report.round].map((f) => (
        <li key={f.home} className={f.home === report.home ? 'scores__mine' : ''}>
          <span>{getClub(f.home).name}<Crest club={getClub(f.home)} size={20} /></span>
          <b>{f.score ? `${f.score[0]} x ${f.score[1]}` : 'x'}</b>
          <span><Crest club={getClub(f.away)} size={20} />{getClub(f.away).name}</span>
        </li>
      ))}
    </ul>
  );
}

const headline = (r: MatchReport, name: string) => {
  const lead = r.score[0] - r.score[1];
  if (!r.minutes) return `${name} viu da tribuna`;
  if (r.tally.goals >= 3) return `Noite de ${name}: ${r.tally.goals} gols`;
  if (r.motm) return `${name}, o craque do jogo`;
  if (r.red) return `${name} é expulso`;
  if (r.rating >= 7.5) return `Grande atuação de ${name}`;
  if (r.rating < 5.5) return `Dia para ${name} esquecer`;
  return lead > 0 ? 'Vitória na conta' : lead < 0 ? 'Derrota para digerir' : 'Um ponto para cada lado';
};

export function Result() {
  const c = useCareer();
  // A tela mostra a partida que acabou, mesmo depois de o save avançar
  const [report] = useState<MatchReport>(c.lastReport!);
  const [reward] = useState<MatchReward>(c.lastReward!);
  const [news] = useState(c.alerts);
  const [tab, setTab] = useState<'sumula' | 'rodada'>('sumula');
  const [asking, setAsking] = useState(false);
  const mine = report.heroHome ? report.home : report.away;
  const ready = useStage((s) => s.ready);
  const lead = report.score[0] - report.score[1];
  const happy = report.minutes > 0 && (report.rating >= 7 || lead > 0);
  useBackdrop({ view: 'vestiario', clubId: mine, spec: useHeroSpec(c.hero, mine, pickKits(report.home, report.away)[report.heroHome ? 0 : 1]), rest: happy ? 'proud' : lead < 0 ? 'sad' : 'ready' });

  useEffect(() => {
    useGame.getState().update((next) => {
      next.alerts = [];
    });
  }, []);
  useEffect(() => {
    if (!ready) return;
    if (happy) useStage.getState().perform(report.tally.goals ? 'celebrate' : 'clap', report.tally.goals ? 3.4 : 2.2, c.hero.gear.celebration);
    if (reward.levels > 0) sound.ui('nivel');
    if (useGame.getState().career?.interview) {
      const t = setTimeout(() => setAsking(true), 1400);
      return () => clearTimeout(t);
    }
    // Só quando o cenário aparece
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const t = report.tally;
  const facts = useMemo(() => [
    [t.goals, 'gol', 'gols'], [t.assists, 'assistência', 'assistências'], [t.shots, 'finalização', 'finalizações'],
    [t.dribbles, 'drible', 'dribles'], [t.tackles + t.interceptions, 'desarme', 'desarmes'],
  ].filter(([n]) => Number(n) > 0).map(([n, one, many]) => plural(Number(n), String(one), String(many))), [t]);
  const need = xpForLevel(c.level);
  const [from, to] = reward.position;

  return (
    <main className="result through">
      <section className="placa result__sheet">
        <ScoreBoard home={report.home} away={report.away} score={report.score} heroHome={report.heroHome} note={`${report.round + 1}ª rodada`} />
        <div className="segment" role="tablist" aria-label="Detalhes">
          <button type="button" role="tab" className="chip chip--grow" aria-selected={tab === 'sumula'} onClick={() => setTab('sumula')}>Súmula</button>
          <button type="button" role="tab" className="chip chip--grow" aria-selected={tab === 'rodada'} onClick={() => setTab('rodada')}>Outros jogos</button>
        </div>
        {tab === 'sumula' ? (
          <>
            <GoalList goals={report.goals} heroHome={report.heroHome} />
            <TeamStatsTable stats={report.stats} home={report.home} away={report.away} heroHome={report.heroHome} />
          </>
        ) : <RoundScores c={c} report={report} />}
        <p className="label result__place">
          {getClub(mine).name}: {from === to || report.round === 0 ? `${fmtOrdinal(to)} lugar` : `do ${fmtOrdinal(from)} para o ${fmtOrdinal(to)} lugar`}
        </p>
      </section>

      <div className="hero-col result__hero">
        <HeroWindow label="Você depois do jogo" />
        <div className="nameplate">
          {report.minutes > 0 && <RatingBadge value={report.rating} size="big" />}
          <div>
            <h1 className="display">{headline(report, heroName(c.hero))}</h1>
            <p className="label">
              {report.minutes > 0 ? `${report.minutes} minutos em campo${facts.length ? `, ${facts.join(', ')}` : ''}` : 'Fora desta partida'}
              {t.passes > 0 && `, ${Math.round((t.passesOk / t.passes) * 100)}% de passes certos`}
            </p>
          </div>
        </div>
      </div>

      <aside className="result__side">
        <Placa className="result__gain">
          {reward.objectives.length > 0 && (
            <ul className="tasks" aria-label="Objetivos do treinador">
              {reward.objectives.map((o) => (
                <li key={o.text} className={o.done ? 'tasks__ok' : 'tasks__no'}>
                  <Icon name={o.done ? 'check' : 'fechar'} size={18} />
                  <span className="grow">{o.text}</span>
                  <small>{o.done ? `+${o.xp} XP` : 'não cumprido'}</small>
                </li>
              ))}
            </ul>
          )}
          {reward.xp.length > 0 && (
            <>
              <ul className="bill" aria-label="Experiência ganha">
                {reward.xp.map((x) => <li key={x.label}><span>{x.label}</span><b>+{x.value}</b></li>)}
                <li className="bill__total"><span>Experiência</span><b>+{reward.xpTotal}</b></li>
              </ul>
              <Gauge label={`Nível ${c.level}`} icon="estrela" value={c.xp} max={need} text={`${c.xp} de ${need} XP`} tone="var(--canario-2)" />
              {reward.levels > 0 && (
                <p className="levelup"><Icon name="estrela" size={18} /> Subiu {plural(reward.levels, 'nível', 'níveis')}: {plural(reward.points, 'ponto', 'pontos')} para evoluir</p>
              )}
            </>
          )}
          <ul className="deltas">
            <Delta icon="prancheta" label="Treinador" value={reward.trust} text={signed(reward.trust, 1)} />
            <Delta icon="coracao" label="Moral" value={reward.morale} text={signed(reward.morale)} />
            <Delta icon="estrela" label="Reputação" value={reward.reputation} text={signed(reward.reputation, 1)} />
            <Delta icon="moeda" label="Salário e bônus" value={reward.money} text={fmtMoney(reward.money)} />
          </ul>
          {(news.length > 0 || reward.achievements.length > 0) && (
            <ul className="flashnews">
              {reward.achievements.length > 0 && <li><Icon name="trofeu" size={16} /> {reward.achievements.length > 1 ? 'Conquistas' : 'Conquista'}: {reward.achievements.join(', ')}</li>}
              {news.map((a) => <li key={a}><Icon name="jornal" size={16} /> {a}</li>)}
            </ul>
          )}
        </Placa>
        <div className="row">
          {c.points > 0 && <Button size="big" icon="grafico" onClick={() => go('jogador')}>Evoluir</Button>}
          <Button variant="main" size="big" icon="avancar" className="grow" onClick={() => go(c.seasonEnd ? 'temporada' : 'painel')}>Continuar</Button>
        </div>
      </aside>
      {asking && <InterviewBox c={c} onClose={() => setAsking(false)} />}
      <p className="sr" role="status">Nota {fmtRating(report.rating)}</p>
    </main>
  );
}
