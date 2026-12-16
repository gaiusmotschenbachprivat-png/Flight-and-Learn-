// Living style guide: the tokens and components the whole app is built from.

import { useState } from 'react'
import { Flame } from '../ui/Companion'
import type { Mood } from '../domain/companion'
import { IconArrowLeft, IconArrowRight, IconHome, IconLearn, IconRepeat, IconSpeaker, IconStar, IconWords } from '../ui/icons'
import { Badge, Button, Card, Chip, Field, Input, Notice, PageHeader, ProgressBar, ProgressRing, Segmented, SectionTitle, Select, Toggle } from '../ui/kit'
import { navigate } from '../ui/router'

const COLORS: [string, string][] = [
  ['--bg', 'Hintergrund · warmes Off-White'],
  ['--surface', 'Fläche · Cremeweiß'],
  ['--surface-2', 'Fläche 2 · dezentes Beige'],
  ['--surface-3', 'Fläche 3'],
  ['--line', 'Linie'],
  ['--ink', 'Text · tiefes Anthrazitgrün'],
  ['--muted', 'Text sekundär'],
  ['--primary', 'Primär · dunkles Waldgrün'],
  ['--sage', 'Salbeigrün'],
  ['--sage-soft', 'Salbei hell'],
  ['--leaf', 'Akzent · natürliches Grün'],
  ['--sand', 'Akzent · Sand/Gold'],
  ['--clay', 'Fehler · gedämpftes Terrakotta'],
  ['--series-1', 'Diagramm 1'],
  ['--series-2', 'Diagramm 2'],
]

export function DesignSystem() {
  const [seg, setSeg] = useState('a')
  const [tog, setTog] = useState(true)
  return (
    <div className="space-y-12">
      <div>
        <button onClick={() => navigate('settings')} className="mb-4 inline-flex items-center gap-1.5 text-[14px] text-muted hover:text-ink">
          <IconArrowLeft size={16} /> Einstellungen
        </button>
        <PageHeader overline="LINGUA" title="Designsystem" sub="Ruhig, warm, präzise. Jede Farbe ist für Hell und Dunkel einzeln gestaltet – nicht invertiert." />
      </div>

      <section>
        <SectionTitle title="Farben" sub="Wechsle den Modus in den Einstellungen, um die dunkle Palette zu sehen." />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {COLORS.map(([v, l]) => (
            <div key={v} className="overflow-hidden rounded-lg border border-line bg-surface">
              <div className="h-16" style={{ background: `var(${v})` }} />
              <div className="px-3 py-2">
                <div className="font-mono text-[11.5px] text-ink">{v}</div>
                <div className="text-[12px] text-muted">{l}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <SectionTitle title="Typografie" sub="Fraunces (Display, Serife mit weichen Formen) · Inter (Text und Bedienung)" />
        <Card className="space-y-4 p-6">
          <div className="font-display text-[40px] font-medium leading-[1.1] tracking-[-0.02em]">Display 40 · mangiare</div>
          <div className="font-display text-[30px] font-medium leading-tight">Titel 30 · Guten Morgen</div>
          <div className="font-display text-[22px] font-medium">Überschrift 22 · Heute</div>
          <div className="text-[16px]">Fließtext 16 · Jeden Tag ein bisschen mehr beherrschen.</div>
          <div className="text-[14px] text-muted">Klein 14 · Hinweise und Metadaten</div>
          <div className="eyebrow">Overline 11 · Kategorie</div>
          <div className="tabular font-display text-[28px]">0123456789 · Tabellenziffern</div>
        </Card>
      </section>

      <section>
        <SectionTitle title="Abstände & Radien" sub="4-px-Raster: 4 · 8 · 12 · 16 · 20 · 24 · 32 · 40 · 56 · Radien 8 · 12 · 16 · 22" />
        <Card className="flex flex-wrap items-end gap-4 p-6">
          {[4, 8, 12, 16, 24, 32, 40, 56].map((s) => (
            <div key={s} className="flex flex-col items-center gap-2">
              <div className="rounded-[3px] bg-sage" style={{ width: s, height: s }} />
              <span className="tabular text-[11px] text-muted">{s}</span>
            </div>
          ))}
          <div className="ml-auto flex gap-3">
            {[8, 12, 16, 22].map((r) => (
              <div key={r} className="grid h-14 w-14 place-items-center border border-line-strong bg-surface-2 text-[11px] text-muted" style={{ borderRadius: r }}>
                {r}
              </div>
            ))}
          </div>
        </Card>
      </section>

      <section>
        <SectionTitle title="Buttons & Eingaben" />
        <Card className="space-y-6 p-6">
          <div className="flex flex-wrap items-center gap-3">
            <Button size="lg">
              Primär groß <IconArrowRight size={18} />
            </Button>
            <Button>Primär</Button>
            <Button variant="secondary">Sekundär</Button>
            <Button variant="soft">Weich</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger">Löschen</Button>
            <Button disabled>Deaktiviert</Button>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Eingabefeld" hint="Hinweistext">
              <Input placeholder="Platzhalter" />
            </Field>
            <Field label="Auswahl">
              <Select>
                <option>Italienisch</option>
              </Select>
            </Field>
            <Field label="Fehlerzustand" error="Bitte ausfüllen.">
              <Input />
            </Field>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <Segmented value={seg} onChange={setSeg} options={[{ value: 'a', label: 'Woche' }, { value: 'b', label: 'Monat' }, { value: 'c', label: 'Jahr' }]} />
            <div className="flex gap-2">
              <Chip active>Aktiv</Chip>
              <Chip>Inaktiv</Chip>
            </div>
            <div className="w-64">
              <Toggle checked={tog} onChange={setTog} label="Schalter" />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge>Neutral</Badge>
            <Badge tone="green">Grün</Badge>
            <Badge tone="leaf">Gefestigt</Badge>
            <Badge tone="sand">Unsicher</Badge>
            <Badge tone="clay">Fehler</Badge>
          </div>
        </Card>
      </section>

      <section>
        <SectionTitle title="Karten, Fortschritt, Hinweise" />
        <div className="grid gap-4 md:grid-cols-3">
          <Card className="p-5">
            <div className="eyebrow">Karte</div>
            <div className="mt-2 font-display text-[22px]">la finestra</div>
            <div className="text-muted">das Fenster</div>
          </Card>
          <Card className="flex items-center gap-5 p-5">
            <ProgressRing value={0.66} size={84} stroke={6}>
              <span className="tabular font-display text-[18px]">66%</span>
            </ProgressRing>
            <div className="flex-1 space-y-3">
              <ProgressBar value={0.66} />
              <ProgressBar value={0.4} tone="sand" />
              <ProgressBar value={0.8} tone="leaf" />
            </div>
          </Card>
          <div className="space-y-3">
            <Notice>Informativer Hinweis.</Notice>
            <Notice tone="warn">Warnender Hinweis.</Notice>
          </div>
        </div>
      </section>

      <section>
        <SectionTitle title="Begleiter „Lume“" sub="Ruhig, freudig, stolz, verschlafen, ermutigend – nur über Licht und Bewegung." />
        <Card className="flex flex-wrap items-end justify-around gap-6 p-8">
          {(['calm', 'happy', 'proud', 'sleepy', 'encouraging'] as Mood[]).map((m) => (
            <div key={m} className="flex flex-col items-center gap-3">
              <Flame mood={m} size={56} />
              <span className="text-[12.5px] text-muted">{{ calm: 'ruhig', happy: 'freudig', proud: 'stolz', sleepy: 'verschlafen', encouraging: 'ermutigend' }[m]}</span>
            </div>
          ))}
        </Card>
      </section>

      <section>
        <SectionTitle title="Icons" sub="24-px-Raster, 1,6 Linienstärke, runde Enden" />
        <Card className="flex flex-wrap gap-6 p-6 text-ink-2">
          {[IconHome, IconLearn, IconRepeat, IconWords, IconSpeaker, IconStar].map((I, i) => (
            <I key={i} size={24} />
          ))}
        </Card>
      </section>
    </div>
  )
}
