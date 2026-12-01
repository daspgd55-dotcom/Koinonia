import Loading from './Loading';
import React, { useEffect, useRef, useState } from 'react';
import { frames } from './mediaFrames';
export default function ImageCropper({ file, onApply, onCancel, busy, frame }) {
  const W = 600,
    H = Math.round(W / (frames[frame]?.ratio || 1.5));
  const canvas = useRef(null),
    photo = useRef(null),
    gesture = useRef(null),
    [ready, setReady] = useState(false),
    [error, setError] = useState(''),
    [zoom, setZoom] = useState(1),
    [pan, setPan] = useState({ x: 0, y: 0 }),
    [mode, setMode] = useState(frame ? 'move' : 'crop'),
    [rect, setRect] = useState({ x: 0, y: 0, w: W, h: H });
  useEffect(() => {
    const url = URL.createObjectURL(file),
      img = new Image();
    img.onload = () => {
      photo.current = img;
      setReady(true);
    };
    img.onerror = () => setError('No pudimos abrir esta imagen. Selecciona otra.');
    img.src = url;
    return () => {
      URL.revokeObjectURL(url);
      photo.current = null;
    };
  }, [file]);
  function draw(target) {
    const img = photo.current;
    if (!img) return;
    const ctx = target.getContext('2d'),
      scale = Math.max(W / img.naturalWidth, H / img.naturalHeight) * zoom,
      w = img.naturalWidth * scale,
      h = img.naturalHeight * scale;
    const x = (W - w) / 2 + Math.max(-(w - W) / 2, Math.min((w - W) / 2, pan.x)),
      y = (H - h) / 2 + Math.max(-(h - H) / 2, Math.min((h - H) / 2, pan.y));
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(img, x, y, w, h);
  }
  useEffect(() => {
    if (ready) draw(canvas.current);
  }, [ready, zoom, pan]);
  const point = (e) => {
    const b = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(W, ((e.clientX - b.left) * W) / b.width)),
      y: Math.max(0, Math.min(H, ((e.clientY - b.top) * H) / b.height)),
    };
  };
  function down(e) {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current = { start: point(e), pan };
  }
  function move(e) {
    if (!gesture.current) return;
    const p = point(e),
      g = gesture.current;
    if (mode === 'move') setPan({ x: g.pan.x + p.x - g.start.x, y: g.pan.y + p.y - g.start.y });
    else
      setRect({
        x: Math.min(g.start.x, p.x),
        y: Math.min(g.start.y, p.y),
        w: Math.max(1, Math.abs(p.x - g.start.x)),
        h: Math.max(1, Math.abs(p.y - g.start.y)),
      });
  }
  async function apply() {
    setError('');
    try {
      const img = photo.current,
        scale = Math.max(W / img.naturalWidth, H / img.naturalHeight) * zoom,
        w = img.naturalWidth * scale,
        h = img.naturalHeight * scale,
        x = (W - w) / 2 + Math.max(-(w - W) / 2, Math.min((w - W) / 2, pan.x)),
        y = (H - h) / 2 + Math.max(-(h - H) / 2, Math.min((h - H) / 2, pan.y)),
        ratio = Math.min(1 / scale, 1600 / Math.max(rect.w, rect.h));
      const out = document.createElement('canvas');
      out.width = Math.max(1, Math.round(rect.w * ratio));
      out.height = Math.max(1, Math.round(rect.h * ratio));
      out
        .getContext('2d')
        .drawImage(
          img,
          (rect.x - x) / scale,
          (rect.y - y) / scale,
          rect.w / scale,
          rect.h / scale,
          0,
          0,
          out.width,
          out.height,
        );
      const blob = await new Promise((resolve) => out.toBlob(resolve, 'image/jpeg', 0.9));
      if (!blob) throw Error();
      await onApply(blob);
    } catch {
      setError('No pudimos preparar el recorte. Intenta nuevamente.');
    }
  }
  return (
    <section className="crop-editor" aria-label="Editor de recorte">
      <h3>Preparar foto antes de subir</h3>
      <p>
        {frame
          ? 'Arrastra para mover la foto dentro del marco. Ajusta el zoom antes de subir.'
          : 'Arrastra para dibujar un recorte libre o selecciona Mover imagen.'}
      </p>
      {error && <p role="alert">{error}</p>}
      <fieldset disabled={busy || !ready}>
        <div
          className={'crop-stage ' + (frame === 'circle' ? 'crop-circle' : '')}
          tabIndex={0}
          aria-label="Mover imagen con las flechas del teclado"
          onKeyDown={(e) => {
            const delta = {
              ArrowLeft: [-10, 0],
              ArrowRight: [10, 0],
              ArrowUp: [0, -10],
              ArrowDown: [0, 10],
            }[e.key];
            if (delta) {
              e.preventDefault();
              setPan((p) => ({ x: p.x + delta[0], y: p.y + delta[1] }));
            }
          }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={() => {
            gesture.current = null;
          }}
          onPointerCancel={() => {
            gesture.current = null;
          }}
        >
          <canvas ref={canvas} width={W} height={H} />
          <div
            className="crop-selection"
            style={{
              left: (rect.x / W) * 100 + '%',
              top: (rect.y / H) * 100 + '%',
              width: (rect.w / W) * 100 + '%',
              height: (rect.h / H) * 100 + '%',
            }}
          />
        </div>
        <label>
          Zoom
          <input
            type="range"
            min="1"
            max="4"
            step="0.05"
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
          />
        </label>
        {!frame && (
          <>
            <label>
              Herramienta
              <select value={mode} onChange={(e) => setMode(e.target.value)}>
                <option value="crop">Dibujar recorte</option>
                <option value="move">Mover imagen</option>
              </select>
            </label>
            <div className="crop-coordinates">
              {[
                ['x', 'Izquierda', W - rect.w],
                ['y', 'Arriba', H - rect.h],
                ['w', 'Ancho', W - rect.x],
                ['h', 'Alto', H - rect.y],
              ].map(([k, label, max]) => (
                <label key={k}>
                  {label}
                  <input
                    type="number"
                    min={k === 'w' || k === 'h' ? 20 : 0}
                    max={Math.floor(max)}
                    value={Math.round(rect[k])}
                    onChange={(e) =>
                      setRect({
                        ...rect,
                        [k]: Math.max(
                          k === 'w' || k === 'h' ? 20 : 0,
                          Math.min(max, Number(e.target.value)),
                        ),
                      })
                    }
                  />
                </label>
              ))}
            </div>
          </>
        )}
        <button
          type="button"
          className="secondary"
          onClick={() => {
            setRect({ x: 0, y: 0, w: W, h: H });
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
        >
          Restablecer encuadre
        </button>
        <button
          type="button"
          className="primary"
          disabled={rect.w < 20 || rect.h < 20}
          onClick={apply}
        >
          {busy ? <Loading inline label="Subiendo…" /> : 'Subir foto recortada'}
        </button>
      </fieldset>
      <button type="button" className="text-button" disabled={busy} onClick={onCancel}>
        Descartar foto seleccionada
      </button>
    </section>
  );
}
