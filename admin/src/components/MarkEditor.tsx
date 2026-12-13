import { useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  MARK_PRESETS,
  SIGNATURE_PRESET_KEYS,
  STAMP_PRESET_KEYS,
  type MarkCategory,
} from "../lib/markPresets";
import { getLastExportHandle, saveLastExportHandle } from "../lib/lastSaveLocation";
import { useLanguage, type PlainTranslationKey } from "../lib/i18n";

const PRESET_LABEL_KEYS: Record<string, PlainTranslationKey> = {
  "sig-white": "presetSigWhite",
  "sig-dark": "presetSigDark",
  "sig-plain-sage": "presetSigSage",
  "sig-pixel": "presetSigPixel",
  "sig-cat": "presetSigCat",
  "sig-gold": "presetSigGold",
  "sig-heart": "presetSigHeart",
  "sig-blush": "presetSigBlush",
  "stamp-circle": "presetStampCircle",
  "stamp-oval": "presetStampOval",
};

// 移植自 scripts/mark-editor.html 的画布合成逻辑（签名/印章两个图层，各自
// 独立调位置/角度/粗细/颜色/透明度/投影），原样保留数学部分，只是从原来的
// 手写 DOM 脚本改成 React 组件。这是后台里独立的一个子页面（不嵌进"上传新
// 内容"表单），导出方式也保持原样——存成一个 PNG 文件，Kai 再去上传页手动
// 选那张图——刻意保留这层解耦，方便以后要把它单独拆成一个工具时不用扯皮。

type LayerState = {
  category: MarkCategory;
  enabled: boolean;
  presetKey: string;
  markImg: HTMLImageElement | null;
  tintedCanvas: HTMLCanvasElement | null;
  color: string;
  rotation: number;
  weightPct: number;
  scalePct: number;
  opacityPct: number;
  shadowOn: boolean;
  shadowStrengthPct: number;
  shadowDark: boolean;
  posX: number;
  posY: number;
};

function makeLayerState(category: MarkCategory, presetKey: string): LayerState {
  const preset = MARK_PRESETS[presetKey];
  return {
    category,
    enabled: category === "signature",
    presetKey,
    markImg: null,
    tintedCanvas: null,
    color: preset.defaultColor,
    rotation: 0,
    weightPct: 0,
    scalePct: preset.defaultScale,
    opacityPct: preset.defaultOpacity,
    shadowOn: true,
    shadowStrengthPct: category === "signature" ? 55 : 45,
    shadowDark: true,
    posX: category === "signature" ? 0.945 : 0.86,
    posY: 0.945,
  };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// 把任意来源的图（保留其 alpha 形状）重新填成指定纯色，输出到一个较大尺寸的
// 离屏 canvas，保证不管最终摆多大都是"缩小"而不是"放大"，不会糊。
function buildTintedMaster(img: HTMLImageElement, color: string, weightPct = 0): HTMLCanvasElement {
  const MASTER = 1400;
  const ratio = img.height / img.width;
  const w = MASTER;
  const h = Math.round(MASTER * ratio);
  const off = document.createElement("canvas");
  off.width = w;
  off.height = h;
  const octx = off.getContext("2d")!;

  if (weightPct) {
    // 签名是手写图片而非真实字体，没有轮廓数据可调；用"模糊笔画边缘再重新拉
    // 阈值"模拟粗细：weightPct>0 把边缘往外扩（变粗），<0 往内收（变细）
    const blurPx = Math.max(0.5, (Math.abs(weightPct) / 100) * w * 0.02);
    octx.filter = `blur(${blurPx}px)`;
    octx.drawImage(img, 0, 0, w, h);
    octx.filter = "none";
    const imgData = octx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const mid = 128;
    const shift = (weightPct / 100) * 140;
    const gain = 3.2;
    for (let i = 3; i < data.length; i += 4) {
      data[i] = Math.max(0, Math.min(255, (data[i] - mid + shift) * gain + mid));
    }
    octx.putImageData(imgData, 0, 0);
  } else {
    octx.drawImage(img, 0, 0, w, h);
  }

  octx.globalCompositeOperation = "source-atop";
  octx.fillStyle = color;
  octx.fillRect(0, 0, w, h);
  octx.globalCompositeOperation = "source-over";
  return off;
}

function markPixelSize(layer: LayerState, wallpaperImg: HTMLImageElement) {
  if (!layer.tintedCanvas) return { w: 0, h: 0 };
  const w = wallpaperImg.width * (layer.scalePct / 100);
  const ratio = layer.tintedCanvas.height / layer.tintedCanvas.width;
  return { w, h: w * ratio };
}

function drawLayer(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, wallpaperImg: HTMLImageElement, layer: LayerState) {
  if (!layer.enabled || !layer.tintedCanvas || !layer.markImg) return;
  const { w: markW, h: markH } = markPixelSize(layer, wallpaperImg);
  const cx = layer.posX * canvas.width;
  const cy = layer.posY * canvas.height;

  if (layer.shadowOn) {
    const shadowColor = layer.shadowDark ? "#000000" : "#ffffff";
    const shadowCanvas = buildTintedMaster(layer.markImg, shadowColor, layer.weightPct);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((layer.rotation * Math.PI) / 180);
    ctx.globalAlpha = (layer.shadowStrengthPct / 100) * (layer.opacityPct / 100);
    ctx.filter = `blur(${Math.max(1, markW * 0.035)}px)`;
    ctx.drawImage(shadowCanvas, -markW / 2, -markH / 2, markW, markH);
    ctx.filter = "none";
    ctx.restore();
  }

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((layer.rotation * Math.PI) / 180);
  ctx.globalAlpha = layer.opacityPct / 100;
  ctx.drawImage(layer.tintedCanvas, -markW / 2, -markH / 2, markW, markH);
  ctx.restore();
}

const LAYER_KEYS = ["signature", "stamp"] as const;
type LayerKey = (typeof LAYER_KEYS)[number];

export function MarkEditor() {
  const { t } = useLanguage();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const wallpaperImgRef = useRef<HTMLImageElement | null>(null);
  const layersRef = useRef<Record<LayerKey, LayerState>>({
    signature: makeLayerState("signature", "sig-white"),
    stamp: makeLayerState("stamp", "stamp-circle"),
  });
  const viewZoomRef = useRef(1);
  const baseDisplayWidthRef = useRef<number | null>(null);
  const selectedLayerRef = useRef<LayerKey | null>(null);
  const draggingLayerRef = useRef<LayerKey | null>(null);

  const [hasWallpaper, setHasWallpaper] = useState(false);
  const [filename, setFilename] = useState("wallpaper_signed.png");
  const [saveHint, setSaveHint] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [, setVersion] = useState(0);
  const rerender = () => setVersion((v) => v + 1);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (typeof window !== "undefined" && !("showSaveFilePicker" in window)) {
      setSaveHint(t("meSaveHintNoPicker"));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function render() {
    const canvas = canvasRef.current;
    const wallpaperImg = wallpaperImgRef.current;
    if (!canvas || !wallpaperImg) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(wallpaperImg, 0, 0, canvas.width, canvas.height);
    drawLayer(ctx, canvas, wallpaperImg, layersRef.current.signature);
    drawLayer(ctx, canvas, wallpaperImg, layersRef.current.stamp);
  }

  function recalcBaseWidth() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.style.maxWidth = "100%";
    canvas.style.width = "";
    baseDisplayWidthRef.current = canvas.getBoundingClientRect().width;
    canvas.style.maxWidth = "none";
    applyViewZoom();
  }

  function applyViewZoom() {
    const canvas = canvasRef.current;
    if (!canvas || baseDisplayWidthRef.current == null) return;
    canvas.style.width = Math.round(baseDisplayWidthRef.current * viewZoomRef.current) + "px";
  }

  async function loadWallpaperFile(file: File) {
    const url = URL.createObjectURL(file);
    const img = await loadImage(url);
    wallpaperImgRef.current = img;
    setHasWallpaper(true);
    const canvas = canvasRef.current;
    if (canvas) {
      canvas.width = img.width;
      canvas.height = img.height;
    }
    viewZoomRef.current = 1;
    const baseName = file.name.includes(".") ? file.name.replace(/\.[^.]+$/, "") : file.name;
    setFilename(`${baseName || "wallpaper"}_signed.png`);
    // 等 canvas 真的切到可见状态、有实际尺寸后再量它的显示宽度
    requestAnimationFrame(() => {
      recalcBaseWidth();
      render();
    });
  }

  async function selectPreset(layerKey: LayerKey, presetKey: string) {
    const preset = MARK_PRESETS[presetKey];
    const layer = layersRef.current[layerKey];
    layer.presetKey = presetKey;
    layer.markImg = await loadImage(preset.src);
    layer.color = preset.defaultColor;
    layer.weightPct = 0;
    layer.scalePct = preset.defaultScale;
    layer.opacityPct = preset.defaultOpacity;
    layer.tintedCanvas = buildTintedMaster(layer.markImg, layer.color, layer.weightPct);
    render();
    rerender();
  }

  function retint(layerKey: LayerKey) {
    const layer = layersRef.current[layerKey];
    if (!layer.markImg) return;
    layer.tintedCanvas = buildTintedMaster(layer.markImg, layer.color, layer.weightPct);
    render();
  }

  // 初始化：两个图层的素材先都加载好（印章默认关闭，但素材已就绪，勾选即可用）
  useEffect(() => {
    Promise.all([selectPreset("signature", "sig-white"), selectPreset("stamp", "stamp-circle")]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    function handleResize() {
      if (wallpaperImgRef.current) recalcBaseWidth();
    }
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // 拖拽定位 + 滚轮缩放 + 键盘微调
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    function getCanvasPoint(evt: MouseEvent | TouchEvent) {
      const rect = canvas!.getBoundingClientRect();
      const scaleX = canvas!.width / rect.width;
      const scaleY = canvas!.height / rect.height;
      const t = "touches" in evt ? evt.touches[0] : evt;
      return { x: (t.clientX - rect.left) * scaleX, y: (t.clientY - rect.top) * scaleY };
    }

    function isInsideLayer(layer: LayerState, pt: { x: number; y: number }) {
      if (!layer.enabled || !layer.tintedCanvas || !wallpaperImgRef.current) return false;
      const { w: markW, h: markH } = markPixelSize(layer, wallpaperImgRef.current);
      const cx = layer.posX * canvas!.width;
      const cy = layer.posY * canvas!.height;
      return Math.abs(pt.x - cx) < markW / 2 && Math.abs(pt.y - cy) < markH / 2;
    }

    function hitTest(pt: { x: number; y: number }): LayerKey | null {
      if (isInsideLayer(layersRef.current.stamp, pt)) return "stamp";
      if (isInsideLayer(layersRef.current.signature, pt)) return "signature";
      return null;
    }

    function startDrag(evt: MouseEvent | TouchEvent) {
      if (!wallpaperImgRef.current) return;
      const pt = getCanvasPoint(evt);
      const hit = hitTest(pt);
      if (!hit) return;
      selectedLayerRef.current = hit;
      draggingLayerRef.current = hit;
      rerender();
      evt.preventDefault();
    }

    function moveDrag(evt: MouseEvent | TouchEvent) {
      if (!draggingLayerRef.current) return;
      const pt = getCanvasPoint(evt);
      const layer = layersRef.current[draggingLayerRef.current];
      layer.posX = Math.min(1, Math.max(0, pt.x / canvas!.width));
      layer.posY = Math.min(1, Math.max(0, pt.y / canvas!.height));
      render();
      evt.preventDefault();
    }

    function endDrag() {
      draggingLayerRef.current = null;
    }

    function onWheel(evt: WheelEvent) {
      if (!wallpaperImgRef.current) return;
      evt.preventDefault();
      const pt = getCanvasPoint(evt);
      const hit = hitTest(pt);
      if (hit) {
        selectedLayerRef.current = hit;
        const layer = layersRef.current[hit];
        const next = Math.min(45, Math.max(2, layer.scalePct - evt.deltaY * 0.03));
        layer.scalePct = Math.round(next * 100) / 100;
        render();
        rerender();
      } else {
        const factor = Math.exp(-evt.deltaY * 0.0015);
        viewZoomRef.current = Math.min(6, Math.max(0.1, viewZoomRef.current * factor));
        applyViewZoom();
      }
    }

    function onDblClick() {
      if (!wallpaperImgRef.current) return;
      viewZoomRef.current = 1;
      applyViewZoom();
    }

    function onKeyDown(evt: KeyboardEvent) {
      if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(evt.key)) return;
      const key = selectedLayerRef.current;
      if (!key) return;
      const layer = layersRef.current[key];
      if (!layer.tintedCanvas) return;
      const step = 0.002;
      if (evt.key === "ArrowUp") layer.posY -= step;
      if (evt.key === "ArrowDown") layer.posY += step;
      if (evt.key === "ArrowLeft") layer.posX -= step;
      if (evt.key === "ArrowRight") layer.posX += step;
      render();
      evt.preventDefault();
    }

    canvas.addEventListener("mousedown", startDrag);
    window.addEventListener("mousemove", moveDrag);
    window.addEventListener("mouseup", endDrag);
    canvas.addEventListener("touchstart", startDrag, { passive: false });
    window.addEventListener("touchmove", moveDrag, { passive: false });
    window.addEventListener("touchend", endDrag);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("dblclick", onDblClick);
    window.addEventListener("keydown", onKeyDown);

    return () => {
      canvas.removeEventListener("mousedown", startDrag);
      window.removeEventListener("mousemove", moveDrag);
      window.removeEventListener("mouseup", endDrag);
      canvas.removeEventListener("touchstart", startDrag);
      window.removeEventListener("touchmove", moveDrag);
      window.removeEventListener("touchend", endDrag);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("dblclick", onDblClick);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [hasWallpaper]);

  function handleWallpaperInput(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (f) loadWallpaperFile(f);
  }

  function updateLayer(layerKey: LayerKey, patch: Partial<LayerState>) {
    Object.assign(layersRef.current[layerKey], patch);
    render();
    rerender();
  }

  function resetAll() {
    for (const key of LAYER_KEYS) {
      const layer = layersRef.current[key];
      layer.rotation = 0;
      layer.posX = layer.category === "signature" ? 0.945 : 0.86;
      layer.posY = 0.945;
      selectPreset(key, layer.presetKey);
    }
  }

  async function handleExport() {
    const canvas = canvasRef.current;
    if (!canvas || !wallpaperImgRef.current) return;
    const name = filename.trim() || "wallpaper_signed.png";

    canvas.toBlob(async (blob) => {
      if (!blob) return;
      const showSaveFilePicker = (window as unknown as { showSaveFilePicker?: (opts: unknown) => Promise<FileSystemFileHandle> })
        .showSaveFilePicker;
      if (showSaveFilePicker) {
        // Chrome / Edge：弹出系统"另存为"对话框，可以自己选文件夹和文件名。
        // startIn 传上次导出那个文件的 handle（如果权限还有效），对话框
        // 会直接停在那个文件所在的文件夹，不用每次都重新翻一遍。
        const lastHandle = await getLastExportHandle();
        try {
          const handle = await showSaveFilePicker({
            suggestedName: name,
            types: [{ description: t("pngFileTypeDescription"), accept: { "image/png": [".png"] } }],
            ...(lastHandle ? { startIn: lastHandle } : {}),
          });
          const writable = await (handle as unknown as { createWritable: () => Promise<WritableStream> }).createWritable();
          const w = writable as unknown as { write: (b: Blob) => Promise<void>; close: () => Promise<void> };
          await w.write(blob);
          await w.close();
          await saveLastExportHandle(handle);
          setToast(t("meExportToast"));
          return;
        } catch (err) {
          if ((err as { name?: string }).name === "AbortError") return; // 用户在另存为对话框里点了取消
        }
      }
      // Firefox / Safari 等不支持系统另存为对话框的浏览器：退回默认下载方式，
      // 只能指定文件名，文件夹固定是浏览器设置里的默认下载位置
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      setToast(t("meExportToast"));
    }, "image/png");
  }

  function renderPresetGrid(layerKey: LayerKey, keys: string[]) {
    const layer = layersRef.current[layerKey];
    return (
      <div className="me-preset-grid">
        {keys.map((key) => {
          const labelKey = PRESET_LABEL_KEYS[key];
          return (
            <button
              type="button"
              key={key}
              className={`me-preset-btn${layer.presetKey === key ? " active" : ""}`}
              onClick={() => selectPreset(layerKey, key)}
            >
              {labelKey ? t(labelKey) : MARK_PRESETS[key].label}
            </button>
          );
        })}
      </div>
    );
  }

  function renderLayerPanel(layerKey: LayerKey, title: string, keys: string[]) {
    const layer = layersRef.current[layerKey];
    return (
      <div className={`me-layer-panel${layer.enabled ? "" : " disabled"}`}>
        <div className="me-layer-header">
          <label className="me-checkbox-row">
            <input
              type="checkbox"
              checked={layer.enabled}
              onChange={(e) => updateLayer(layerKey, { enabled: e.target.checked })}
            />
            {title}
          </label>
        </div>

        <div className="me-group">
          <label>{t("meStyleLabel")}</label>
          {renderPresetGrid(layerKey, keys)}
        </div>

        <div className="me-group">
          <label>{t("meColorLabel")}</label>
          <div className="me-color-row">
            <input
              type="color"
              value={layer.color}
              onChange={(e) => {
                layer.color = e.target.value;
                retint(layerKey);
                rerender();
              }}
            />
            <button
              type="button"
              className="secondary"
              onClick={() => {
                layer.color = MARK_PRESETS[layer.presetKey].defaultColor;
                retint(layerKey);
                rerender();
              }}
            >
              {t("meResetColorButton")}
            </button>
          </div>
        </div>

        <div className="me-group">
          <label>{t("meRotationLabel")}</label>
          <div className="me-row">
            <input
              type="range"
              min={-45}
              max={45}
              step={1}
              value={layer.rotation}
              onChange={(e) => updateLayer(layerKey, { rotation: Number(e.target.value) })}
            />
            <span className="me-val">{layer.rotation}°</span>
          </div>
        </div>

        {layer.category === "signature" && (
          <div className="me-group">
            <label>{t("meWeightLabel")}</label>
            <div className="me-row">
              <input
                type="range"
                min={-50}
                max={50}
                step={1}
                value={layer.weightPct}
                onChange={(e) => {
                  layer.weightPct = Number(e.target.value);
                  retint(layerKey);
                  rerender();
                }}
              />
              <span className="me-val">{layer.weightPct}</span>
            </div>
          </div>
        )}

        <div className="me-group">
          <label>{t("meSizeLabel")}</label>
          <div className="me-row">
            <input
              type="range"
              min={2}
              max={45}
              step={0.5}
              value={layer.scalePct}
              onChange={(e) => updateLayer(layerKey, { scalePct: Number(e.target.value) })}
            />
            <span className="me-val">{layer.scalePct}%</span>
          </div>
        </div>

        <div className="me-group">
          <label>{t("meOpacityLabel")}</label>
          <div className="me-row">
            <input
              type="range"
              min={10}
              max={100}
              step={1}
              value={layer.opacityPct}
              onChange={(e) => updateLayer(layerKey, { opacityPct: Number(e.target.value) })}
            />
            <span className="me-val">{layer.opacityPct}%</span>
          </div>
        </div>

        <div className="me-group">
          <label>{t("meShadowLabel")}</label>
          <div className="me-checkbox-row">
            <input
              type="checkbox"
              checked={layer.shadowOn}
              onChange={(e) => updateLayer(layerKey, { shadowOn: e.target.checked })}
            />
            <span>{t("meShadowEnableLabel")}</span>
          </div>
          <div className="me-row" style={{ marginTop: 8 }}>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={layer.shadowStrengthPct}
              onChange={(e) => updateLayer(layerKey, { shadowStrengthPct: Number(e.target.value) })}
            />
            <span className="me-val">{layer.shadowStrengthPct}%</span>
          </div>
          <div className="me-checkbox-row" style={{ marginTop: 8 }}>
            <input
              type="checkbox"
              checked={layer.shadowDark}
              onChange={(e) => updateLayer(layerKey, { shadowDark: e.target.checked })}
            />
            <span>{t("meShadowDarkLabel")}</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="me-page">
      <div className="me-canvas-area" ref={stageRef}>
        {!hasWallpaper && <div className="me-empty">{t("meEmptyHint")}</div>}
        <canvas ref={canvasRef} style={{ display: hasWallpaper ? "block" : "none" }} />
      </div>
      <div className="me-sidebar">
        <h2 className="me-title">{t("meTitle")}</h2>
        <p className="me-sub">{t("meSubHint")}</p>

        <div className="me-group">
          <label>{t("meStep1Label")}</label>
          <input type="file" accept="image/*" onChange={handleWallpaperInput} />
        </div>

        {renderLayerPanel("signature", t("meSignatureTitle"), SIGNATURE_PRESET_KEYS)}
        {renderLayerPanel("stamp", t("meStampTitle"), STAMP_PRESET_KEYS)}

        <p className="me-hint">
          {t("mePositionHint")}
          <br />
          {t("meScaleHint")}
        </p>

        <div className="me-group">
          <label>{t("meFilenameLabel")}</label>
          <input type="text" value={filename} onChange={(e) => setFilename(e.target.value)} />
          {saveHint && <p className="me-hint">{saveHint}</p>}
        </div>

        <button type="button" onClick={handleExport} disabled={!hasWallpaper}>
          {t("meExportButton")}
        </button>
        <button type="button" className="secondary" onClick={resetAll} disabled={!hasWallpaper}>
          {t("meResetAllButton")}
        </button>
      </div>
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
