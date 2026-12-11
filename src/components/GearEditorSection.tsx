import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  CircleDot,
  Filter,
  Layers,
  Package,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AccessoryKind,
  FilterKind,
  LensKind,
  UserAccessory,
  UserFilter,
  UserGear,
  UserLens,
} from '../types/gear';
import { nanoid } from '../data/userGear';

interface GearEditorSectionProps {
  gear: UserGear;
  onGearChange: (gear: UserGear) => void;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function FmtLens({ lens }: { lens: UserLens }) {
  const range = lens.zoomMaxMm
    ? `${lens.focalLengthMm}–${lens.zoomMaxMm}mm`
    : `${lens.focalLengthMm}mm`;
  return (
    <span>
      {lens.name} &mdash; {range} f/{lens.maxAperture}
      {lens.hasOIS && <span className="ml-1 text-[10px] text-[#1F9668] font-semibold">OIS</span>}
    </span>
  );
}

function FmtFilter({ f }: { f: UserFilter }) {
  if (f.kind === 'ND' && f.ndStops != null) {
    return (
      <span>
        {f.name} &mdash; ND{Math.round(Math.pow(2, f.ndStops))} ({f.ndStops} stops)
      </span>
    );
  }
  if (f.kind === 'Variable-ND') {
    return (
      <span>
        {f.name} &mdash; Variable ND {f.variableNdMinStops}–{f.variableNdMaxStops} stops
      </span>
    );
  }
  return <span>{f.name} &mdash; {f.kind}</span>;
}

// ---------------------------------------------------------------------------
// Lens Modal
// ---------------------------------------------------------------------------

const LENS_KINDS: LensKind[] = ['prime', 'zoom', 'tilt-shift', 'fisheye'];
const POPULAR_BRANDS = ['Sony', 'Sigma', 'Tamron', 'Zeiss', 'Samyang', 'Tokina', 'Viltrox', 'Other'];

interface LensFormState {
  name: string;
  brand: string;
  focalLengthMm: string;
  zoomMaxMm: string;
  maxAperture: string;
  kind: LensKind;
  weatherSealed: boolean;
  hasOIS: boolean;
}

function emptyLensForm(): LensFormState {
  return { name: '', brand: 'Sony', focalLengthMm: '', zoomMaxMm: '', maxAperture: '', kind: 'prime', weatherSealed: false, hasOIS: false };
}

function lensToForm(l: UserLens): LensFormState {
  return {
    name: l.name,
    brand: l.brand,
    focalLengthMm: String(l.focalLengthMm),
    zoomMaxMm: l.zoomMaxMm ? String(l.zoomMaxMm) : '',
    maxAperture: String(l.maxAperture),
    kind: l.kind,
    weatherSealed: l.weatherSealed ?? false,
    hasOIS: l.hasOIS ?? false,
  };
}

function LensModal({
  initial,
  onSave,
  onClose,
}: {
  initial: LensFormState;
  onSave: (l: Omit<UserLens, 'id'>) => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState(initial);
  const isZoom = form.kind === 'zoom';

  const f = (k: keyof LensFormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((p) => ({ ...p, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value }));

  function handleSave() {
    const fl = Number(form.focalLengthMm);
    const ap = Number(form.maxAperture);
    if (!fl || !ap || !form.name) return;
    onSave({
      name: form.name,
      brand: form.brand,
      focalLengthMm: fl,
      zoomMaxMm: isZoom && form.zoomMaxMm ? Number(form.zoomMaxMm) : undefined,
      maxAperture: ap,
      kind: form.kind,
      weatherSealed: form.weatherSealed,
      hasOIS: form.hasOIS,
    });
  }

  return (
    <ModalShell title="Add / Edit Lens" onClose={onClose}>
      <label className="gear-label">Lens Name
        <input className="gear-input" value={form.name} onChange={f('name')} placeholder="e.g. Sony FE 85mm f/1.8" />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="gear-label">Brand
          <select className="gear-input" value={form.brand} onChange={f('brand')}>
            {POPULAR_BRANDS.map((b) => <option key={b}>{b}</option>)}
          </select>
        </label>
        <label className="gear-label">Type
          <select className="gear-input" value={form.kind} onChange={f('kind')}>
            {LENS_KINDS.map((k) => <option key={k}>{k}</option>)}
          </select>
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="gear-label">{isZoom ? 'Focal (wide end, mm)' : 'Focal length (mm)'}
          <input className="gear-input" type="number" min="8" max="600" value={form.focalLengthMm} onChange={f('focalLengthMm')} placeholder="e.g. 85" />
        </label>
        {isZoom ? (
          <label className="gear-label">Focal (tele end, mm)
            <input className="gear-input" type="number" min="10" max="600" value={form.zoomMaxMm} onChange={f('zoomMaxMm')} placeholder="e.g. 200" />
          </label>
        ) : <div />}
      </div>
      <label className="gear-label">Max aperture
        <input className="gear-input" type="number" step="0.1" min="0.9" max="11" value={form.maxAperture} onChange={f('maxAperture')} placeholder="e.g. 1.8" />
      </label>
      <div className="flex gap-5 text-sm">
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={form.weatherSealed} onChange={f('weatherSealed')} className="rounded" />
          Weather sealed
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={form.hasOIS} onChange={f('hasOIS')} className="rounded" />
          Optical IS (OIS/OSS)
        </label>
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <button onClick={onClose} className="gear-btn-secondary">Cancel</button>
        <button onClick={handleSave} className="gear-btn-primary">Save lens</button>
      </div>
    </ModalShell>
  );
}

// ---------------------------------------------------------------------------
// Filter Modal
// ---------------------------------------------------------------------------

const FILTER_KINDS: FilterKind[] = ['ND', 'Variable-ND', 'CPL', 'UV', 'GND', 'Star', 'Infrared'];

interface FilterFormState {
  name: string;
  kind: FilterKind;
  ndStops: string;
  variableNdMinStops: string;
  variableNdMaxStops: string;
  diameterMm: string;
}

function emptyFilterForm(): FilterFormState {
  return { name: '', kind: 'ND', ndStops: '3', variableNdMinStops: '1', variableNdMaxStops: '8', diameterMm: '' };
}

function FilterModal({ onSave, onClose }: { onSave: (f: Omit<UserFilter, 'id'>) => void; onClose: () => void }) {
  const [form, setForm] = useState(emptyFilterForm());
  const f = (k: keyof FilterFormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((p) => ({ ...p, [k]: e.target.value }));

  function handleSave() {
    if (!form.name) return;
    onSave({
      name: form.name,
      kind: form.kind,
      ndStops: form.kind === 'ND' ? Number(form.ndStops) : undefined,
      variableNdMinStops: form.kind === 'Variable-ND' ? Number(form.variableNdMinStops) : undefined,
      variableNdMaxStops: form.kind === 'Variable-ND' ? Number(form.variableNdMaxStops) : undefined,
      diameterMm: form.diameterMm ? Number(form.diameterMm) : undefined,
    });
  }

  const ND_STOPS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  return (
    <ModalShell title="Add Filter" onClose={onClose}>
      <label className="gear-label">Filter name
        <input className="gear-input" value={form.name} onChange={f('name')} placeholder="e.g. Tiffen ND64" />
      </label>
      <label className="gear-label">Type
        <select className="gear-input" value={form.kind} onChange={f('kind')}>
          {FILTER_KINDS.map((k) => <option key={k}>{k}</option>)}
        </select>
      </label>
      {form.kind === 'ND' && (
        <label className="gear-label">ND stops
          <select className="gear-input" value={form.ndStops} onChange={f('ndStops')}>
            {ND_STOPS.map((s) => (
              <option key={s} value={s}>{s} stops — ND{Math.round(Math.pow(2, s))}</option>
            ))}
          </select>
        </label>
      )}
      {form.kind === 'Variable-ND' && (
        <div className="grid grid-cols-2 gap-3">
          <label className="gear-label">Min stops
            <input className="gear-input" type="number" min="1" max="10" value={form.variableNdMinStops} onChange={f('variableNdMinStops')} />
          </label>
          <label className="gear-label">Max stops
            <input className="gear-input" type="number" min="1" max="12" value={form.variableNdMaxStops} onChange={f('variableNdMaxStops')} />
          </label>
        </div>
      )}
      <label className="gear-label">Filter diameter (mm, optional)
        <input className="gear-input" type="number" min="37" max="150" value={form.diameterMm} onChange={f('diameterMm')} placeholder="e.g. 77" />
      </label>
      <div className="flex justify-end gap-2 pt-2">
        <button onClick={onClose} className="gear-btn-secondary">Cancel</button>
        <button onClick={handleSave} className="gear-btn-primary">Save filter</button>
      </div>
    </ModalShell>
  );
}

// ---------------------------------------------------------------------------
// Accessory Modal
// ---------------------------------------------------------------------------

const ACCESSORY_KINDS: { kind: AccessoryKind; label: string }[] = [
  { kind: 'tripod', label: 'Tripod' },
  { kind: 'monopod', label: 'Monopod' },
  { kind: 'remote-shutter', label: 'Remote Shutter' },
  { kind: 'flash', label: 'External Flash' },
  { kind: 'ringlight', label: 'Ring Light' },
  { kind: 'reflector', label: 'Reflector' },
  { kind: 'diffuser', label: 'Diffuser' },
  { kind: 'drone', label: 'Drone' },
  { kind: 'lens-hood', label: 'Lens Hood' },
  { kind: 'teleconverter', label: 'Teleconverter' },
];

function AccessoryModal({ onSave, onClose }: { onSave: (a: Omit<UserAccessory, 'id'>) => void; onClose: () => void }) {
  const [kind, setKind] = useState<AccessoryKind>('tripod');
  const [name, setName] = useState('');
  const [tcMultiplier, setTcMultiplier] = useState('1.4');

  return (
    <ModalShell title="Add Accessory" onClose={onClose}>
      <label className="gear-label">Type
        <select className="gear-input" value={kind} onChange={(e) => setKind(e.target.value as AccessoryKind)}>
          {ACCESSORY_KINDS.map((a) => <option key={a.kind} value={a.kind}>{a.label}</option>)}
        </select>
      </label>
      <label className="gear-label">Name / Model
        <input className="gear-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Joby GorillaPod 5K" />
      </label>
      {kind === 'teleconverter' && (
        <label className="gear-label">Multiplier
          <select className="gear-input" value={tcMultiplier} onChange={(e) => setTcMultiplier(e.target.value)}>
            <option value="1.4">1.4×</option>
            <option value="2.0">2.0×</option>
          </select>
        </label>
      )}
      <div className="flex justify-end gap-2 pt-2">
        <button onClick={onClose} className="gear-btn-secondary">Cancel</button>
        <button
          onClick={() => {
            if (!name) return;
            onSave({ kind, name, tcMultiplier: kind === 'teleconverter' ? Number(tcMultiplier) : undefined });
          }}
          className="gear-btn-primary"
        >Save accessory</button>
      </div>
    </ModalShell>
  );
}

// ---------------------------------------------------------------------------
// Reusable modal shell
// ---------------------------------------------------------------------------

function ModalShell({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const modalNode = (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-[#17151E]/45 backdrop-blur-sm p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md max-h-[85vh] overflow-y-auto liquid-glass-sheet rounded-t-[28px] sm:rounded-[28px] shadow-2xl p-5 pb-[calc(20px+env(safe-area-inset-bottom,0px))] sm:pb-5 space-y-3.5 animate-ios-sheet sm:animate-ios-popover">
        <div className="flex items-center justify-between">
          <h3 className="font-serif-display text-lg font-semibold text-[#171514]">{title}</h3>
          <button type="button" onClick={onClose} aria-label="Close modal" className="p-1.5 rounded-full hover:bg-black/8 cursor-pointer ios-press">
            <X strokeWidth={2} className="w-4 h-4 text-[#4C4943]" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
}

// ---------------------------------------------------------------------------
// Row item
// ---------------------------------------------------------------------------

function GearRow({ label, onEdit, onDelete }: { label: React.ReactNode; onEdit?: () => void; onDelete: () => void }) {
  return (
    <div className="flex items-center justify-between gap-2 py-2.5 border-b border-black/6 last:border-0">
      <span className="text-sm text-[#171514] min-w-0 truncate">{label}</span>
      <div className="flex items-center gap-1 shrink-0">
        {onEdit && (
          <button onClick={onEdit} className="p-1.5 rounded-xl hover:bg-[#EFEAFF] cursor-pointer">
            <Pencil strokeWidth={1.8} className="w-3.5 h-3.5 text-[#5B46B3]" />
          </button>
        )}
        <button onClick={onDelete} className="p-1.5 rounded-xl hover:bg-[#FFE8DE] cursor-pointer">
          <Trash2 strokeWidth={1.8} className="w-3.5 h-3.5 text-[#B84220]" />
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Section header
// ---------------------------------------------------------------------------

function SectionHeader({
  icon,
  title,
  count,
  onAdd,
}: {
  icon: React.ReactNode;
  title: string;
  count: number;
  onAdd: () => void;
}) {
  return (
    <div className="flex items-center justify-between mb-2">
      <div className="flex items-center gap-2">
        {icon}
        <span className="text-[14px] font-bold text-[#171514]">{title}</span>
        {count > 0 && (
          <span className="px-1.5 py-0.5 rounded-full bg-black/8 text-[11px] font-bold text-[#4C4943]">{count}</span>
        )}
      </div>
      <button
        onClick={onAdd}
        className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-gradient-to-r from-[#E56A43] to-[#D04868] text-white text-[11px] font-bold cursor-pointer ios-press"
      >
        <Plus strokeWidth={2.2} className="w-3 h-3" /> Add
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

type Modal = 'lens' | 'filter' | 'accessory' | null;

export const GearEditorSection: React.FC<GearEditorSectionProps> = ({ gear, onGearChange }) => {
  const [openModal, setOpenModal] = useState<Modal>(null);
  const [editingLens, setEditingLens] = useState<UserLens | null>(null);

  function addLens(data: Omit<UserLens, 'id'>) {
    if (editingLens) {
      onGearChange({ ...gear, lenses: gear.lenses.map((l) => l.id === editingLens.id ? { ...data, id: l.id } : l) });
    } else {
      onGearChange({ ...gear, lenses: [...gear.lenses, { ...data, id: nanoid() }] });
    }
    setOpenModal(null);
    setEditingLens(null);
  }

  function removeLens(id: string) {
    onGearChange({ ...gear, lenses: gear.lenses.filter((l) => l.id !== id) });
  }

  function addFilter(data: Omit<UserFilter, 'id'>) {
    onGearChange({ ...gear, filters: [...gear.filters, { ...data, id: nanoid() }] });
    setOpenModal(null);
  }

  function removeFilter(id: string) {
    onGearChange({ ...gear, filters: gear.filters.filter((f) => f.id !== id) });
  }

  function addAccessory(data: Omit<UserAccessory, 'id'>) {
    onGearChange({ ...gear, accessories: [...gear.accessories, { ...data, id: nanoid() }] });
    setOpenModal(null);
  }

  function removeAccessory(id: string) {
    onGearChange({ ...gear, accessories: gear.accessories.filter((a) => a.id !== id) });
  }

  const totalItems = gear.lenses.length + gear.filters.length + gear.accessories.length;

  return (
    <>
      <section className="glass-panel rounded-[28px] p-5 space-y-5">
        <div>
          <div className="flex items-center gap-2.5 mb-1">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#E56A43] to-[#5B46B3] text-white flex items-center justify-center">
              <Package strokeWidth={1.8} className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-serif-display text-xl font-semibold text-[#171514]">My Gear Bag</h2>
              <p className="text-xs text-[#4C4943]">
                {totalItems > 0
                  ? `${gear.lenses.length} lens${gear.lenses.length !== 1 ? 'es' : ''} · ${gear.filters.length} filter${gear.filters.length !== 1 ? 's' : ''} · ${gear.accessories.length} accessor${gear.accessories.length !== 1 ? 'ies' : 'y'} — Live Shoot recommendations adapt to what you carry`
                  : 'Add your lenses, filters & accessories — the advisor snaps to gear you actually own'}
              </p>
            </div>
          </div>
        </div>

        {/* Lenses */}
        <div>
          <SectionHeader
            icon={<Camera strokeWidth={1.75} className="w-4 h-4 text-[#E56A43]" />}
            title="Lenses"
            count={gear.lenses.length}
            onAdd={() => { setEditingLens(null); setOpenModal('lens'); }}
          />
          {gear.lenses.length === 0 ? (
            <p className="text-xs text-[#6B6760] py-2">No lenses added yet. The advisor assumes any focal length is available.</p>
          ) : (
            gear.lenses.map((l) => (
              <GearRow
                key={l.id}
                label={<FmtLens lens={l} />}
                onEdit={() => { setEditingLens(l); setOpenModal('lens'); }}
                onDelete={() => removeLens(l.id)}
              />
            ))
          )}
        </div>

        {/* Filters */}
        <div>
          <SectionHeader
            icon={<Filter strokeWidth={1.75} className="w-4 h-4 text-[#5B46B3]" />}
            title="Filters"
            count={gear.filters.length}
            onAdd={() => setOpenModal('filter')}
          />
          {gear.filters.length === 0 ? (
            <p className="text-xs text-[#6B6760] py-2">No filters added. Add your ND / CPL filters to get gear-aware ND recommendations.</p>
          ) : (
            gear.filters.map((f) => (
              <GearRow
                key={f.id}
                label={<FmtFilter f={f} />}
                onDelete={() => removeFilter(f.id)}
              />
            ))
          )}
        </div>

        {/* Accessories */}
        <div>
          <SectionHeader
            icon={<Layers strokeWidth={1.75} className="w-4 h-4 text-[#1F9668]" />}
            title="Accessories"
            count={gear.accessories.length}
            onAdd={() => setOpenModal('accessory')}
          />
          {gear.accessories.length === 0 ? (
            <p className="text-xs text-[#6B6760] py-2">No accessories. Add your tripod to unlock long-exposure waterfall & astro recommendations.</p>
          ) : (
            gear.accessories.map((a) => (
              <GearRow
                key={a.id}
                label={
                  <span>
                    <CircleDot strokeWidth={1.75} className="w-3 h-3 inline mr-1.5 text-[#1F9668]" />
                    {a.name} ({a.kind}{a.tcMultiplier ? ` ${a.tcMultiplier}×` : ''})
                  </span>
                }
                onDelete={() => removeAccessory(a.id)}
              />
            ))
          )}
        </div>
      </section>

      {/* Modals */}
      {openModal === 'lens' && (
        <LensModal
          initial={editingLens ? lensToForm(editingLens) : emptyLensForm()}
          onSave={addLens}
          onClose={() => { setOpenModal(null); setEditingLens(null); }}
        />
      )}
      {openModal === 'filter' && (
        <FilterModal onSave={addFilter} onClose={() => setOpenModal(null)} />
      )}
      {openModal === 'accessory' && (
        <AccessoryModal onSave={addAccessory} onClose={() => setOpenModal(null)} />
      )}
    </>
  );
};
