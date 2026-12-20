import React, { useEffect, useRef, useState } from 'react';
import { SlideCanvasData, SlideCanvasElement, SlideItem } from '../types/feed';

interface AuthenticSlideCanvasProps {
  slide: SlideItem;
  className?: string;
  maxHeightPx?: number;
}

function renderCanvasElement(el: SlideCanvasElement, idx: number) {
  const baseStyle: React.CSSProperties = {
    position: 'absolute',
    left: `${el.x}px`,
    top: `${el.y}px`,
    width: `${Math.max(1, el.w)}px`,
    height: `${Math.max(1, el.h)}px`,
    transform: el.rotDeg ? `rotate(${el.rotDeg}deg)` : undefined,
    transformOrigin: 'center center',
    boxSizing: 'border-box',
  };

  if (el.kind === 'image' && el.imageUrl) {
    return (
      <img
        key={el.id || idx}
        src={el.imageUrl}
        alt={el.imageAlt || ''}
        referrerPolicy="no-referrer"
        draggable={false}
        onError={(e) => {
          const img = e.currentTarget;
          const cur = img.getAttribute('src') || '';
          if (cur.startsWith('/uploads/') && !img.dataset.triedCdn) {
            img.dataset.triedCdn = '1';
            img.src = cur.replace(/^\/uploads\//, '/cdn/media/');
            return;
          }
          if (cur.startsWith('/cdn/media/') && !img.dataset.triedUploads) {
            img.dataset.triedUploads = '1';
            img.src = cur.replace(/^\/cdn\/media\//, '/uploads/');
            return;
          }
          img.style.display = 'none';
        }}
        style={{
          ...baseStyle,
          objectFit: 'contain',
          borderRadius: el.borderRadiusPt ? `${el.borderRadiusPt}px` : undefined,
          border:
            el.borderColor && el.borderWidthPt
              ? `${Math.max(0.5, el.borderWidthPt)}px solid ${el.borderColor}`
              : undefined,
        }}
      />
    );
  }

  if (el.kind === 'table' && Array.isArray(el.tableRows) && el.tableRows.length > 0) {
    return (
      <div
        key={el.id || idx}
        style={{
          ...baseStyle,
          overflow: 'hidden',
        }}
      >
        <table
          style={{
            width: '100%',
            height: '100%',
            borderCollapse: 'collapse',
            tableLayout: 'fixed',
          }}
        >
          <tbody>
            {el.tableRows.map((row, rIdx) => (
              <tr key={rIdx}>
                {row.map((cell, cIdx) => (
                  <td
                    key={cIdx}
                    style={{
                      backgroundColor:
                        cell.fillColor ||
                        (rIdx === 0 ? 'rgba(15, 23, 42, 0.14)' : 'rgba(255,255,255,0.65)'),
                      color: cell.textColor || '#0f172a',
                      fontWeight: cell.bold || rIdx === 0 ? 700 : 400,
                      textAlign: cell.align || 'left',
                      fontSize: '12px',
                      lineHeight: 1.25,
                      padding: '5px 7px',
                      border: '1px solid rgba(100,116,139,0.35)',
                      overflowWrap: 'break-word',
                      verticalAlign: 'middle',
                    }}
                  >
                    {cell.text}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (el.shapeType === 'line') {
    return (
      <div
        key={el.id || idx}
        style={{
          ...baseStyle,
          height: `${Math.max(1, el.borderWidthPt || 1.5)}px`,
          backgroundColor: el.borderColor || el.fillColor || '#334155',
        }}
      />
    );
  }

  const radius =
    el.shapeType === 'ellipse'
      ? '9999px'
      : el.borderRadiusPt
      ? `${el.borderRadiusPt}px`
      : el.shapeType === 'roundRect'
      ? '10px'
      : undefined;

  const justifyContent =
    el.verticalAlign === 'middle'
      ? 'center'
      : el.verticalAlign === 'bottom'
      ? 'flex-end'
      : 'flex-start';

  const hasVisibleFill = Boolean(el.gradientCss || (el.fillColor && el.fillColor !== 'transparent'));

  return (
    <div
      key={el.id || idx}
      style={{
        ...baseStyle,
        background: el.gradientCss || el.fillColor || 'transparent',
        opacity: typeof el.fillOpacity === 'number' && hasVisibleFill ? undefined : 1,
        borderRadius: radius,
        border:
          el.borderColor && el.borderWidthPt
            ? `${Math.max(0.75, el.borderWidthPt)}px solid ${el.borderColor}`
            : undefined,
        display: 'flex',
        flexDirection: 'column',
        justifyContent,
        padding: '4px 6px',
        overflow: 'hidden',
      }}
    >
      {Array.isArray(el.paragraphs) &&
        el.paragraphs.map((p, pIdx) => (
          <div
            key={pIdx}
            style={{
              textAlign: p.align || 'left',
              paddingLeft: p.level ? `${Math.min(4, p.level) * 16}px` : undefined,
              marginBottom: '4px',
              lineHeight: 1.24,
              wordBreak: 'break-word',
              overflowWrap: 'break-word',
            }}
          >
            {p.bullet && (
              <span
                style={{
                  marginRight: '6px',
                  color: p.runs[0]?.color || '#0f172a',
                  fontSize: p.runs[0]?.fontSizePt ? `${p.runs[0].fontSizePt}px` : '16px',
                }}
              >
                {p.bullet}
              </span>
            )}
            {p.runs.map((run, rIdx) => (
              <span
                key={rIdx}
                style={{
                  color: run.color || '#0f172a',
                  fontSize: run.fontSizePt ? `${run.fontSizePt}px` : '16px',
                  fontWeight: run.bold ? 700 : 400,
                  fontStyle: run.italic ? 'italic' : 'normal',
                  textDecoration: run.underline ? 'underline' : 'none',
                  fontFamily: run.fontFamily || 'system-ui, -apple-system, sans-serif',
                  whiteSpace: 'pre-wrap',
                }}
              >
                {run.text}
              </span>
            ))}
          </div>
        ))}
    </div>
  );
}

const sanitizeSlideText = (raw?: string): string => {
  const s = String(raw || '').trim();
  if (!s) return '';
  const weirdChars = (s.match(/[ï×¥Ô÷£îÇÃÌÙÛÒÅÁÍýÐ¢±µ®¬ªº§¶¤¥¦¨©«»]/g) || []).length;
  const replacementChars = (s.match(/\uFFFD/g) || []).length;
  if (replacementChars >= 2 || (weirdChars >= 3 && weirdChars / s.length >= 0.08)) {
    return '';
  }
  return s;
};

export const AuthenticSlideCanvas: React.FC<AuthenticSlideCanvasProps> = ({
  slide,
  className = '',
  maxHeightPx,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [boxSize, setBoxSize] = useState<{ w: number; h: number }>({ w: 360, h: 202 });
  const [renderedImageFailed, setRenderedImageFailed] = useState<boolean>(false);

  const canvas: SlideCanvasData | undefined = slide.canvas;
  const widthPt = Math.max(200, canvas?.widthPt || 960);
  const heightPt = Math.max(150, canvas?.heightPt || 540);

  useEffect(() => {
    setRenderedImageFailed(false);
  }, [slide.id, canvas?.renderedImageUrl]);

  useEffect(() => {
    const node = hostRef.current;
    if (!node) return;
    const measure = () => {
      const rect = node.getBoundingClientRect();
      if (rect.width > 10) {
        const nextW = rect.width;
        const nextH = maxHeightPx ? Math.min(rect.height || maxHeightPx, maxHeightPx) : rect.height;
        setBoxSize((prev) =>
          Math.abs(prev.w - nextW) < 0.5 && Math.abs(prev.h - nextH) < 0.5
            ? prev
            : { w: nextW, h: nextH }
        );
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(node);
    return () => ro.disconnect();
  }, [maxHeightPx, widthPt, heightPt]);

  if (!canvas) return null;

  const maxH = maxHeightPx || (boxSize.h > 40 ? boxSize.h : (boxSize.w * heightPt) / widthPt);
  const scale = Math.max(0.1, Math.min(boxSize.w / widthPt, maxH / heightPt));
  const scaledW = Math.round(widthPt * scale);
  const scaledH = Math.round(heightPt * scale);

  if (canvas.renderedImageUrl && !renderedImageFailed) {
    return (
      <div
        ref={hostRef}
        className={`w-full h-full flex items-center justify-center overflow-hidden ${className}`}
      >
        <div
          style={{ width: `${scaledW}px`, height: `${scaledH}px` }}
          className="relative bg-white shadow-2xl border border-black/20 rounded-sm overflow-hidden flex items-center justify-center"
        >
          <img
            src={canvas.renderedImageUrl}
            alt={sanitizeSlideText(slide.title) || `Diapositive ${slide.slideNumber}`}
            referrerPolicy="no-referrer"
            draggable={false}
            onError={(e) => {
              const img = e.currentTarget;
              const cur = img.getAttribute('src') || '';
              if (cur.startsWith('/uploads/') && !img.dataset.triedCdn) {
                img.dataset.triedCdn = '1';
                img.src = cur.replace(/^\/uploads\//, '/cdn/media/');
                return;
              }
              if (cur.startsWith('/cdn/media/') && !img.dataset.triedUploads) {
                img.dataset.triedUploads = '1';
                img.src = cur.replace(/^\/cdn\/media\//, '/uploads/');
                return;
              }
              setRenderedImageFailed(true);
            }}
            className="w-full h-full object-contain bg-white select-none"
          />
        </div>
      </div>
    );
  }

  const elements = Array.isArray(canvas.elements) ? canvas.elements : [];
  const hasRenderableElements = elements.length > 0;
  const accent = slide.themeColor || '#f97316';
  const safeTitle = sanitizeSlideText(slide.title) || `Diapositive ${slide.slideNumber || 1}`;
  const safeSubtitle = sanitizeSlideText(slide.subtitle);
  const safeBodyText = sanitizeSlideText(slide.bodyText);
  const safeBullets = (slide.bulletPoints || []).map((b) => sanitizeSlideText(b)).filter(Boolean);
  const safeSections = (slide.sections || [])
    .map((sec) => ({
      ...sec,
      heading: sanitizeSlideText(sec.heading),
      body: sanitizeSlideText(sec.body),
    }))
    .filter((sec) => sec.heading || sec.body);

  if (!hasRenderableElements) {
    return (
      <div
        ref={hostRef}
        className={`w-full h-full flex items-center justify-center overflow-hidden ${className}`}
      >
        <div
          style={{
            width: `${scaledW}px`,
            height: `${scaledH}px`,
            background:
              canvas.backgroundGradient ||
              'linear-gradient(135deg, #0f172a 0%, #111827 55%, #1e293b 100%)',
          }}
          className="relative shadow-2xl border border-white/15 rounded-sm overflow-hidden select-none"
        >
          <div
            style={{
              width: `${widthPt}px`,
              height: `${heightPt}px`,
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
              borderTop: `8px solid ${accent}`,
            }}
            className="relative flex flex-col justify-between p-12 text-white box-border"
          >
            <div className="flex items-center justify-between gap-4 border-b border-white/15 pb-5">
              <span
                style={{ color: accent }}
                className="text-lg font-mono font-bold uppercase tracking-widest"
              >
                Slide {String(slide.slideNumber || 1).padStart(2, '0')}
              </span>
              <span className="px-3.5 py-1 rounded-full bg-white/10 text-sm font-semibold text-slate-200">
                MultiScroll Deck
              </span>
            </div>

            <div className="my-auto space-y-5 overflow-hidden">
              <h2 className="text-4xl font-black leading-tight text-white line-clamp-2">
                {safeTitle}
              </h2>
              {safeSubtitle ? (
                <p style={{ color: accent }} className="text-2xl font-semibold line-clamp-2">
                  {safeSubtitle}
                </p>
              ) : null}
              {safeBodyText ? (
                <p className="text-xl text-slate-200 leading-relaxed line-clamp-4 whitespace-pre-line">
                  {safeBodyText}
                </p>
              ) : null}
              {safeBullets.length > 0 ? (
                <ul className="space-y-2.5 text-xl text-slate-100 list-disc list-inside">
                  {safeBullets.slice(0, 4).map((b, i) => (
                    <li key={i} className="line-clamp-1">
                      {b}
                    </li>
                  ))}
                </ul>
              ) : null}
              {safeSections.length > 0 && !safeBodyText && safeBullets.length === 0 ? (
                <div className="grid grid-cols-2 gap-4">
                  {safeSections.slice(0, 2).map((sec, idx) => (
                    <div
                      key={sec.id || idx}
                      className="p-5 rounded-xl bg-white/[0.06] border border-white/10"
                    >
                      {sec.heading ? (
                        <h3 className="text-lg font-bold text-white mb-1.5 line-clamp-1">
                          {sec.heading}
                        </h3>
                      ) : null}
                      {sec.body ? (
                        <p className="text-base text-slate-300 line-clamp-3">{sec.body}</p>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="flex items-center justify-between text-sm text-slate-400 border-t border-white/10 pt-4">
              <span>Présentation interactive</span>
              <span className="font-mono">#{slide.slideNumber || 1}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={hostRef}
      className={`w-full h-full flex items-center justify-center overflow-hidden ${className}`}
    >
      <div
        style={{
          width: `${scaledW}px`,
          height: `${scaledH}px`,
          backgroundColor: canvas.backgroundColor || '#ffffff',
          backgroundImage: canvas.backgroundImageUrl
            ? `url(${canvas.backgroundImageUrl})`
            : canvas.backgroundGradient,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
        className="relative shadow-2xl border border-black/20 rounded-sm overflow-hidden select-none"
      >
        <div
          style={{
            width: `${widthPt}px`,
            height: `${heightPt}px`,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            position: 'relative',
          }}
        >
          {elements.map((el, idx) => renderCanvasElement(el, idx))}
        </div>
      </div>
    </div>
  );
};
