import { useState } from 'react';
import { Camera, Check, ChevronDown } from 'lucide-react';
import { SONY_CAMERAS } from '../data/sonyCameras';
import type { SonyCameraSpec } from '../types/camera';
import { hapticSelection } from '../native/liveShootBridge';
import { Sheet } from './Sheet';

interface SonyCameraDropdownProps {
  selectedCamera: SonyCameraSpec;
  onSelectCamera: (camera: SonyCameraSpec) => void;
  disabled?: boolean;
}

export function SonyCameraDropdown({ selectedCamera, onSelectCamera, disabled }: SonyCameraDropdownProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="body-selector ios-press" aria-haspopup="dialog" aria-expanded={open} disabled={disabled}
        aria-label={`Select camera, ${selectedCamera.name}`} onClick={() => { void hapticSelection(); setOpen(true); }}>
        <Camera size={18} />
        <span key={selectedCamera.id}><span className="maker">Sony </span>{selectedCamera.shortName}</span>
        <ChevronDown size={16} />
      </button>
      {open && (
        <Sheet title="Choose a camera" onClose={() => setOpen(false)}>
          {(['APS-C', 'Full-Frame'] as const).map(format => (
            <section key={format} className="camera-list">
              <h3>{format} · {format === 'APS-C' ? '1.5× crop' : '1× crop'}</h3>
              {SONY_CAMERAS.filter(c => c.sensorFormat === format).map(c => (
                <button key={c.id} className="ios-press" aria-pressed={selectedCamera.id === c.id}
                  onClick={() => { void hapticSelection(); onSelectCamera(c); setOpen(false); }}>
                  <span>
                    <strong>{c.name}</strong>
                    <small>{c.megapixels} MP · {c.afPoints} AF points · {c.ibisStops ? `${c.ibisStops}-stop IBIS` : 'No IBIS'}</small>
                  </span>
                  {selectedCamera.id === c.id && <Check size={19} />}
                </button>
              ))}
            </section>
          ))}
        </Sheet>
      )}
    </>
  );
}
