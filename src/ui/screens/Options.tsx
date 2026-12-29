/** Opções: som, qualidade gráfica, nomes dos clubes e o save. */
import { useRef, useState } from 'react';
import { openSave, packSave, type SaveFile } from '../../career/savefile';
import { heroName } from '../../career/squads';
import { CLUBS, getClub } from '../../data/clubs';
import { QUALITY, type QualityId } from '../../scene/quality';
import { sound } from '../../audio/sound';
import { useGame } from '../../store/game';
import { go, useNav } from '../../store/nav';
import { useSettings } from '../../store/settings';
import { toast } from '../../store/toast';
import { Button, Choice, Modal, Placa, Slider } from '../kit';
import { Crest } from '../pixel/Crest';

const QUALITIES = (Object.keys(QUALITY) as QualityId[]).map((id) => ({ id, label: QUALITY[id].label, hint: QUALITY[id].hint }));
const FIELDS = [
  { key: 'name', label: 'Nome', max: 18 },
  { key: 'short', label: 'Sigla', max: 4 },
  { key: 'stadium', label: 'Estádio', max: 28 },
] as const;

function ClubEditor() {
  const names = useSettings((s) => s.clubNames);
  const patch = useSettings((s) => s.patch);
  const change = (id: string, key: 'name' | 'short' | 'stadium', value: string) => {
    const club = { ...names[id], [key]: key === 'short' ? value.toUpperCase() : value };
    // Campo vazio volta ao nome original
    if (!value.trim()) delete club[key];
    const next = { ...names, [id]: club };
    if (!Object.keys(club).length) delete next[id];
    patch({ clubNames: next });
  };
  return (
    <ul className="club-edit">
      {CLUBS.map((c) => (
        <li key={c.id}>
          <Crest club={getClub(c.id)} size={36} />
          {FIELDS.map((f) => (
            <input
              key={f.key}
              className={`field club-edit__${f.key}`}
              aria-label={`${f.label} do ${c.name}`}
              placeholder={f.key === 'stadium' ? c.stadium.name : c[f.key]}
              value={names[c.id]?.[f.key] ?? ''}
              maxLength={f.max}
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => change(c.id, f.key, e.target.value)}
            />
          ))}
        </li>
      ))}
    </ul>
  );
}

/** Guardar a carreira em arquivo, trazer de volta ou apagar. */
function Progress() {
  const career = useGame((s) => s.career);
  const trial = useGame((s) => s.trial);
  const erase = useGame((s) => s.erase);
  const picker = useRef<HTMLInputElement>(null);
  const [ask, setAsk] = useState<'apagar' | SaveFile | null>(null);
  const close = () => setAsk(null);

  const download = () => {
    if (!career) return;
    const nick = heroName(career.hero).normalize('NFD').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();
    const url = URL.createObjectURL(new Blob([packSave(career, useSettings.getState().clubNames)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `football-legends-${nick || 'carreira'}-${career.league.season}-r${career.league.round + 1}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    toast('Save enviado para os downloads.', 'baixar');
  };

  const load = (save: SaveFile) => {
    if (Object.keys(save.clubNames).length) useSettings.getState().patch({ clubNames: save.clubNames });
    useGame.setState({ career: save.career, trial: null, draft: null });
    toast(`Carreira de ${heroName(save.career.hero)} carregada.`, 'check');
    go('painel');
  };

  const read = async (file: File | undefined) => {
    if (!file) return;
    const save = openSave(await file.text());
    if (!save) toast('Esse arquivo não é um save do jogo.', 'fechar');
    else if (career || trial) setAsk(save);
    else load(save);
  };

  const incoming = ask && ask !== 'apagar' ? ask.career : null;
  return (
    <div className="form-row">
      <h2 className="label">Seu progresso</h2>
      <p className="muted form-hint">A carreira fica salva neste navegador a cada passo. Baixe o save para guardar uma cópia ou continuar em outro lugar.</p>
      <div className="row row--wrap">
        <Button icon="baixar" disabled={!career} onClick={download}>Baixar save</Button>
        <Button icon="subir" onClick={() => picker.current?.click()}>Carregar save</Button>
        <Button variant="danger" icon="lixo" disabled={!career && !trial} onClick={() => setAsk('apagar')}>Apagar carreira</Button>
      </div>
      <input
        ref={picker}
        type="file"
        accept=".json,application/json"
        hidden
        aria-label="Arquivo de save"
        onChange={(e) => {
          void read(e.target.files?.[0]);
          // Permite escolher o mesmo arquivo de novo
          e.target.value = '';
        }}
      />

      {incoming && (
        <Modal title="Trocar de carreira?" onClose={close}>
          <p>
            O arquivo traz {heroName(incoming.hero)}
            {incoming.contract ? `, ${getClub(incoming.contract.clubId).name}` : ''}, temporada {incoming.league.season}.
            {' '}A carreira de {heroName((career ?? trial)!.hero)} sai deste navegador. Baixe o save dela antes, se quiser guardar.
          </p>
          <div className="row row--wrap modal__actions">
            <Button variant="main" icon="check" sfx="confirma" onClick={() => load(ask as SaveFile)}>Trocar</Button>
            <Button data-safe onClick={close}>Cancelar</Button>
          </div>
        </Modal>
      )}
      {ask === 'apagar' && (
        <Modal title="Apagar a carreira?" onClose={close}>
          <p>Personagem, contrato, títulos e estatísticas somem deste navegador. Não dá para desfazer.</p>
          <div className="row row--wrap modal__actions">
            <Button
              variant="danger"
              icon="lixo"
              onClick={() => {
                erase();
                close();
                go('menu');
              }}
            >
              Apagar tudo
            </Button>
            <Button data-safe onClick={close}>Manter</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

export function Options() {
  const { volume, muted, quality, clubNames, patch } = useSettings();
  const from = useNav((s) => s.from);
  const career = useGame((s) => s.career);
  const signed = !!career?.contract;
  const back = from === 'opcoes' || (from !== 'menu' && !signed) ? 'menu' : from;

  return (
    <main className="options screen">
      <Placa className="options__box">
        <header className="create__head">
          <Button square size="small" icon="voltar" aria-label="Voltar" sfx="volta" onClick={() => go(back)} />
          <h1 className="display">Opções</h1>
          {back !== 'menu' && <Button size="small" icon="casa" onClick={() => go('menu')}>Menu principal</Button>}
        </header>
        <div className="options__grid">
          <section className="stack" aria-label="Som e imagem">
            <Slider
              label="Volume"
              value={muted ? 0 : Math.round(volume * 100)}
              min={0}
              max={100}
              step={5}
              format={(v) => (v ? `${v}%` : 'Mudo')}
              onChange={(v) => {
                patch({ volume: v / 100, muted: v === 0 });
                sound.ui('toque');
              }}
            />
            <Choice label="Qualidade da imagem" value={quality} options={QUALITIES} onChange={(q) => patch({ quality: q })} />
            <Progress />
          </section>
          <section className="stack" aria-label="Editar clubes">
            <div className="row row--between">
              <h2 className="label">Editar clubes</h2>
              <Button
                size="small"
                icon="girar"
                disabled={!Object.keys(clubNames).length}
                onClick={() => {
                  patch({ clubNames: {} });
                  toast('Nomes originais de volta.', 'escudo');
                }}
              >
                Restaurar nomes
              </Button>
            </div>
            <p className="muted form-hint">Troque nome, sigla e estádio de cada clube. Deixe em branco para usar o original.</p>
            <ClubEditor />
          </section>
        </div>
      </Placa>
    </main>
  );
}
