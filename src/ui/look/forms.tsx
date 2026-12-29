/**
 * Formulários do personagem. Cada aba é uma entrada em LOOK_TABS: para acrescentar uma,
 * escreva o formulário e registre aqui.
 */
import type { ComponentType } from 'react';
import type { HeroProfile, Identity } from '../../career/types';
import {
  ACCESSORIES, BEARD_STYLES, BOOT_COLORS, BOOT_MODELS, BROW_STYLES, BUILD_TYPES, CELEBRATIONS, CLOTH_COLORS, EYE_COLORS, EYE_SHAPES,
  FACE_SHAPES, HAIR_COLORS, HAIR_STYLES, HEIGHT_RANGE, SKIN_TONES, SLEEVE_STYLES, WEIGHT_RANGE, type AccessoryId, type Appearance, type Gear,
} from '../../data/appearance';
import { POSITIONS, type Position } from '../../data/attributes';
import type { Kit, KitPattern } from '../../data/clubs';
import { NATIONS } from '../../data/nations';
import { useStage, type Zoom } from '../../store/stage';
import { sound } from '../../audio/sound';
import { Choice, Slider, Swatches } from '../kit';
import { Flag } from '../pixel/Flag';
import { Icon, type IconName } from '../pixel/Icon';

export interface LookForm {
  hero: HeroProfile;
  onChange: (hero: HeroProfile) => void;
}

const patchLook = (f: LookForm, p: Partial<Appearance>) => f.onChange({ ...f.hero, appearance: { ...f.hero.appearance, ...p } });
const patchGear = (f: LookForm, p: Partial<Gear>) => f.onChange({ ...f.hero, gear: { ...f.hero.gear, ...p } });
const patchKit = (f: LookForm, p: Partial<Kit>) => f.onChange({ ...f.hero, trainingKit: { ...f.hero.trainingKit, ...p } });
const patchId = (f: LookForm, p: Partial<Identity>) => f.onChange({ ...f.hero, identity: { ...f.hero.identity, ...p } });

const SKIN_LABELS = ['Muito clara', 'Clara', 'Clara dourada', 'Bege', 'Morena clara', 'Morena', 'Morena escura', 'Negra', 'Negra escura', 'Retinta'];
const SKINS = SKIN_TONES.map((hex, i) => ({ hex, label: SKIN_LABELS[i] }));
const CLOTH_LABELS = ['Branco', 'Canário', 'Laranja', 'Vermelho', 'Vinho', 'Roxo', 'Azul', 'Celeste', 'Turquesa', 'Verde', 'Verde escuro', 'Cinza', 'Preto'];
const CLOTHS = CLOTH_COLORS.map((hex, i) => ({ hex, label: CLOTH_LABELS[i] }));
const clothIndex = (hex: string) => CLOTH_COLORS.findIndex((c) => c === hex);
const BOOTS = BOOT_COLORS.map((b) => ({ hex: b.main, label: b.label }));

function TextField({ label, value, max, onChange, hint, required }: { label: string; value: string; max: number; onChange: (v: string) => void; hint?: string; required?: boolean }) {
  return (
    <label className="form-row">
      <span className="label">{label}</span>
      <input
        className="field"
        value={value}
        maxLength={max}
        required={required}
        aria-invalid={required && !value.trim() ? true : undefined}
        autoComplete="off"
        spellCheck={false}
        onFocus={(e) => e.target.select()}
        onChange={(e) => onChange(e.target.value)}
      />
      {hint && <span className="muted form-hint">{hint}</span>}
    </label>
  );
}

export function IdentityForm(f: LookForm) {
  const { identity: id } = f.hero;
  const positions = (Object.keys(POSITIONS) as Position[]).map((p) => ({ id: p, label: POSITIONS[p].label, hint: POSITIONS[p].hint }));
  return (
    <>
      <div className="form-pair">
        <TextField label="Nome" value={id.firstName} max={14} required onChange={(firstName) => patchId(f, { firstName })} />
        <TextField label="Sobrenome" value={id.lastName} max={16} required onChange={(lastName) => patchId(f, { lastName })} />
      </div>
      <TextField label="Apelido" value={id.nickname} max={12} hint="Vai no placar e na narração. Sem apelido, usamos o sobrenome." onChange={(nickname) => patchId(f, { nickname })} />
      <Choice label="Posição" value={id.position} options={positions} onChange={(position) => patchId(f, { position })} />
      <Choice label="Pé dominante" value={id.foot} options={[{ id: 'direito', label: 'Direito' }, { id: 'esquerdo', label: 'Esquerdo' }]} onChange={(foot) => patchId(f, { foot })} />
      <Slider label="Idade" value={id.age} min={16} max={21} format={(v) => `${v} anos`} onChange={(age) => patchId(f, { age })} />
      <div className="form-row">
        <label className="label" htmlFor="nacionalidade">Nacionalidade</label>
        <div className="row">
          <Flag id={id.nationality} size={48} />
          <select id="nacionalidade" className="field" value={id.nationality} onChange={(e) => patchId(f, { nationality: e.target.value })}>
            {NATIONS.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
          </select>
        </div>
      </div>
    </>
  );
}

export function FaceForm(f: LookForm) {
  const a = f.hero.appearance;
  return (
    <>
      <Swatches label="Tom de pele" colors={SKINS} value={a.skin} onChange={(skin) => patchLook(f, { skin })} />
      <Choice label="Formato do rosto" value={a.face} options={FACE_SHAPES} onChange={(face) => patchLook(f, { face })} />
      <Choice label="Olhos" value={a.eyes} options={EYE_SHAPES} onChange={(eyes) => patchLook(f, { eyes })} />
      <Swatches label="Cor dos olhos" colors={EYE_COLORS} value={a.eyeColor} onChange={(eyeColor) => patchLook(f, { eyeColor })} />
      <Choice label="Sobrancelhas" value={a.brows} options={BROW_STYLES} onChange={(brows) => patchLook(f, { brows })} />
      <Choice label="Barba" value={a.beard} options={BEARD_STYLES} onChange={(beard) => patchLook(f, { beard })} />
    </>
  );
}

export function HairForm(f: LookForm) {
  const a = f.hero.appearance;
  return (
    <>
      <Choice label="Penteado" value={a.hair} options={HAIR_STYLES} onChange={(hair) => patchLook(f, { hair })} />
      <Swatches label="Cor do cabelo e da barba" colors={HAIR_COLORS} value={a.hairColor} onChange={(hairColor) => patchLook(f, { hairColor })} />
    </>
  );
}

export function BodyForm(f: LookForm) {
  const a = f.hero.appearance;
  return (
    <>
      <Choice label="Tipo físico" value={a.build} options={BUILD_TYPES} onChange={(build) => patchLook(f, { build })} />
      <Slider label="Altura" value={a.height} min={HEIGHT_RANGE[0]} max={HEIGHT_RANGE[1]} format={(v) => `${(v / 100).toFixed(2).replace('.', ',')} m`} onChange={(height) => patchLook(f, { height })} />
      <Slider label="Peso" value={a.weight} min={WEIGHT_RANGE[0]} max={WEIGHT_RANGE[1]} format={(v) => `${v} kg`} onChange={(weight) => patchLook(f, { weight })} />
      <p className="muted form-hint">Altos ganham no cabeceio e na força; baixos, no drible e na arrancada.</p>
    </>
  );
}

const PATTERNS: { id: KitPattern; label: string }[] = [
  { id: 'lisa', label: 'Lisa' }, { id: 'listras', label: 'Listras' }, { id: 'faixas', label: 'Faixas' }, { id: 'diagonal', label: 'Diagonal' },
  { id: 'peito', label: 'Faixa no peito' }, { id: 'metades', label: 'Metades' }, { id: 'mangas', label: 'Mangas de outra cor' },
];

const isLight = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return 0.3 * ((n >> 16) & 255) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255) > 140;
};

export function KitForm(f: LookForm) {
  const k = f.hero.trainingKit;
  // Mangas acompanham a camisa, a não ser no modelo que as destaca; o número precisa contrastar
  const shirt = (p: Partial<Kit>) => {
    const next = { ...k, ...p };
    next.sleeves = next.pattern === 'mangas' ? next.shirt2 : next.shirt;
    next.number = isLight(next.shirt) ? (isLight(next.shirt2) ? '#1b1c20' : next.shirt2) : '#f3f1ea';
    patchKit(f, next);
  };
  return (
    <>
      <p className="muted form-hint">Esta é a sua roupa de treino. Ao assinar contrato, você veste o uniforme do clube.</p>
      <Swatches label="Camisa" colors={CLOTHS} value={clothIndex(k.shirt)} onChange={(i) => shirt({ shirt: CLOTH_COLORS[i] })} />
      <Swatches label="Detalhe da camisa" colors={CLOTHS} value={clothIndex(k.shirt2)} onChange={(i) => shirt({ shirt2: CLOTH_COLORS[i] })} />
      <Choice label="Modelo" value={k.pattern} options={PATTERNS} onChange={(pattern) => shirt({ pattern })} />
      <Choice label="Mangas" value={f.hero.gear.sleeves} options={SLEEVE_STYLES} onChange={(sleeves) => patchGear(f, { sleeves })} />
      <Swatches label="Shorts" colors={CLOTHS} value={clothIndex(k.shorts)} onChange={(i) => patchKit(f, { shorts: CLOTH_COLORS[i] })} />
      <Swatches label="Meias" colors={CLOTHS} value={clothIndex(k.socks)} onChange={(i) => patchKit(f, { socks: CLOTH_COLORS[i] })} />
      <NumberField {...f} />
    </>
  );
}

export function NumberField(f: LookForm) {
  const set = (n: number) => f.onChange({ ...f.hero, number: Math.max(1, Math.min(99, n)) });
  return (
    <div className="form-row">
      <span className="label" id="rotulo-numero">Número da camisa</span>
      <div className="stepper" role="group" aria-labelledby="rotulo-numero">
        <button type="button" className="chip" aria-label="Diminuir número" onClick={() => set(f.hero.number - 1)}><Icon name="menos" size={18} /></button>
        <input
          className="field stepper__value"
          inputMode="numeric"
          aria-labelledby="rotulo-numero"
          value={f.hero.number}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const n = Number(e.target.value.replace(/\D/g, '').slice(-2));
            if (n) set(n);
          }}
        />
        <button type="button" className="chip" aria-label="Aumentar número" onClick={() => set(f.hero.number + 1)}><Icon name="mais" size={18} /></button>
      </div>
    </div>
  );
}

export function GearForm(f: LookForm) {
  const g = f.hero.gear;
  const toggle = (id: AccessoryId) => patchGear(f, { accessories: g.accessories.includes(id) ? g.accessories.filter((x) => x !== id) : [...g.accessories, id] });
  return (
    <>
      <Choice label="Chuteira" value={g.bootModel} options={BOOT_MODELS} onChange={(bootModel) => patchGear(f, { bootModel })} />
      <Swatches label="Cor da chuteira" colors={BOOTS} value={g.bootColor} onChange={(bootColor) => patchGear(f, { bootColor })} />
      <fieldset className="form-row">
        <legend>Acessórios</legend>
        <div className="segment">
          {ACCESSORIES.map((a) => (
            <button
              key={a.id}
              type="button"
              className="chip"
              aria-pressed={g.accessories.includes(a.id)}
              onClick={() => {
                sound.ui('toque');
                toggle(a.id);
              }}
            >
              {a.label}
            </button>
          ))}
        </div>
      </fieldset>
      <Choice
        label="Comemoração de gol"
        value={g.celebration}
        options={CELEBRATIONS}
        onChange={(celebration) => {
          patchGear(f, { celebration });
          useStage.getState().perform('celebrate', 3, celebration);
        }}
      />
    </>
  );
}

export interface LookTab {
  id: string;
  label: string;
  icon: IconName;
  zoom: Zoom;
  Form: ComponentType<LookForm>;
}

export const LOOK_TABS: LookTab[] = [
  { id: 'identidade', label: 'Identidade', icon: 'lapis', zoom: 'corpo', Form: IdentityForm },
  { id: 'rosto', label: 'Rosto', icon: 'rosto', zoom: 'rosto', Form: FaceForm },
  { id: 'cabelo', label: 'Cabelo', icon: 'cabelo', zoom: 'rosto', Form: HairForm },
  { id: 'corpo', label: 'Corpo', icon: 'peso', zoom: 'corpo', Form: BodyForm },
  { id: 'uniforme', label: 'Uniforme', icon: 'camisa', zoom: 'corpo', Form: KitForm },
  { id: 'acessorios', label: 'Acessórios', icon: 'chuteira', zoom: 'corpo', Form: GearForm },
];
