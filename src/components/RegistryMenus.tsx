import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Baseline, Eraser, PaintBucket } from 'lucide-react';
import type { Align } from '../utils/registry';

/* ---------------------------------------------------------- colour palette */

const mix = (hex: string, amount: number) => {
  const channel = (start: number) => Math.round(parseInt(hex.slice(start, start + 2), 16) * (1 - amount) + 255 * amount);
  return `#${[1, 3, 5].map(i => channel(i).toString(16).padStart(2, '0')).join('')}`;
};

const THEME = ['#ffffff', '#000000', '#e7e6e6', '#44546a', '#4472c4', '#ed7d31', '#a5a5a5', '#ffc000', '#5b9bd5', '#70ad47'];
const STANDARD = ['#c00000', '#ff0000', '#ffc000', '#ffff00', '#92d050', '#00b050', '#00b0f0', '#0070c0', '#002060', '#7030a0'];
const TINTS = [0.8, 0.6, 0.4];
export const DEFAULT_FILL = '#ffff00';
export const DEFAULT_FONT = '#c00000';

interface PaletteProps {
  recent: readonly string[];
  current?: string;
  /** What the first button says: "No fill" for fills, "Automatic" for font colours. */
  noneLabel?: string;
  onPick: (color: string | null) => void;
}

/** Excel's colours: theme colours with lighter tints, standard colours, recent colours and a custom picker. */
export function ColourPalette({ recent, current, noneLabel = 'No fill', onPick }: PaletteProps) {
  const swatch = (color: string, label = color) => (
    <button
      key={color + label}
      type="button"
      className={`reg-swatch${current === color ? ' on' : ''}`}
      style={{ background: color }}
      title={label}
      aria-label={label}
      onClick={() => onPick(color)}
    />
  );
  return (
    <div className="reg-palette">
      <button type="button" className="reg-palette-row-btn" onClick={() => onPick(null)}><Eraser size={14} />{noneLabel}</button>
      <span className="reg-palette-title">Theme colours</span>
      <div className="reg-swatches">{THEME.map(color => swatch(color))}</div>
      {TINTS.map(amount => (
        <div key={amount} className="reg-swatches tint">{THEME.map(color => swatch(mix(color, amount)))}</div>
      ))}
      <span className="reg-palette-title">Standard colours</span>
      <div className="reg-swatches">{STANDARD.map(color => swatch(color))}</div>
      {recent.length > 0 && (
        <>
          <span className="reg-palette-title">Recent</span>
          <div className="reg-swatches">{recent.map(color => swatch(color))}</div>
        </>
      )}
      <label className="reg-palette-row-btn">
        <PaintBucket size={14} />More colours…
        <input type="color" value={current ?? DEFAULT_FILL} aria-label="Pick any colour" onChange={e => onPick(e.target.value)} />
      </label>
    </div>
  );
}

/* ------------------------------------------------------------ menus */

export type MenuKind = 'cell' | 'row' | 'column';

export type MenuAction =
  | { type: 'fill'; color: string | null }
  | { type: 'font'; color: string | null }
  | { type: 'insert'; where: 'above' | 'below' | 'left' | 'right' }
  | { type: 'delete'; what: 'rows' | 'columns' | 'all' }
  | { type: 'align'; align: Align | null }
  | { type: 'size'; what: 'rows' | 'columns' | 'fit' | 'default' }
  | { type: 'clear' };

export interface MenuItem {
  label: string;
  action: MenuAction;
  disabled?: boolean;
  danger?: boolean;
  /** Draws a divider above the item. */
  separated?: boolean;
}

interface ListProps {
  items: readonly MenuItem[];
  onAction: (action: MenuAction) => void;
}

/** A plain list of commands, used by the toolbar drop-downs and the right-click menu. */
export function ItemList({ items, onAction }: ListProps) {
  return (
    <>
      {items.map(item => (
        <div key={item.label}>
          {item.separated && <div className="reg-menu-sep" />}
          <button
            type="button"
            role="menuitem"
            className={`reg-menu-item${item.danger ? ' danger' : ''}`}
            disabled={item.disabled}
            onClick={() => onAction(item.action)}
          >
            {item.label}
          </button>
        </div>
      ))}
    </>
  );
}

interface MenuProps {
  x: number;
  y: number;
  recent: readonly string[];
  recentFonts: readonly string[];
  items: readonly MenuItem[];
  onAction: (action: MenuAction) => void;
  onClose: () => void;
}

export function ContextMenu({ x, y, recent, recentFonts, items, onAction, onClose }: MenuProps) {
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ x, y });
  const [open, setOpen] = useState<'fill' | 'font' | null>(null);

  // Keep the whole menu on screen.
  useLayoutEffect(() => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect) return;
    setAt({
      x: Math.max(8, Math.min(x, window.innerWidth - rect.width - 8)),
      y: Math.max(8, Math.min(y, window.innerHeight - rect.height - 8)),
    });
  }, [x, y, open]);

  useEffect(() => {
    const away = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) onClose();
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('mousedown', away, true);
    window.addEventListener('keydown', key, true);
    window.addEventListener('blur', onClose);
    window.addEventListener('resize', onClose);
    return () => {
      window.removeEventListener('mousedown', away, true);
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('blur', onClose);
      window.removeEventListener('resize', onClose);
    };
  }, [onClose]);

  return (
    <div ref={box} className="reg-menu" style={{ left: at.x, top: at.y }} role="menu" onContextMenu={e => e.preventDefault()}>
      <button type="button" role="menuitem" className="reg-menu-item" aria-expanded={open === 'fill'} onClick={() => setOpen(value => (value === 'fill' ? null : 'fill'))}>
        <PaintBucket size={14} />Fill colour
      </button>
      {open === 'fill' && <ColourPalette recent={recent} onPick={color => onAction({ type: 'fill', color })} />}
      <button type="button" role="menuitem" className="reg-menu-item" aria-expanded={open === 'font'} onClick={() => setOpen(value => (value === 'font' ? null : 'font'))}>
        <Baseline size={14} />Font colour
      </button>
      {open === 'font' && <ColourPalette recent={recentFonts} noneLabel="Automatic" onPick={color => onAction({ type: 'font', color })} />}
      <div className="reg-menu-sep" />
      <ItemList items={items} onAction={onAction} />
    </div>
  );
}
