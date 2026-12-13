import { useRef } from "react";
import { useLanguage } from "../lib/i18n";

// 一组图里的一张。existing = 数据库里已经有的那一行（编辑页才有）；
// file = 这次新选的文件（新加的图，或者替换已有那张）。
export type SeriesImage = {
  key: string;
  file: File | null;
  previewUrl: string;
  existing: { id: string; image_url: string; compressed_url: string | null; preview_url: string | null } | null;
};

export function imageFromFile(file: File): SeriesImage {
  return {
    key: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2)}`,
    file,
    previewUrl: URL.createObjectURL(file),
    existing: null,
  };
}

// 缩略图一字排开：← → 调顺序，✕ 去掉，"替换"（编辑页）换成另一个文件。
// 排在第一个的就是今日页默认显示的那张。
export function ImageSeriesEditor({
  images,
  onChange,
  allowReplace = false,
}: {
  images: SeriesImage[];
  onChange: (next: SeriesImage[]) => void;
  allowReplace?: boolean;
}) {
  const { t, tf } = useLanguage();
  const replaceInputs = useRef<Record<string, HTMLInputElement | null>>({});

  function move(index: number, delta: number) {
    const next = [...images];
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item);
    onChange(next);
  }

  function remove(index: number) {
    onChange(images.filter((_, i) => i !== index));
  }

  function replace(index: number, file: File) {
    onChange(images.map((img, i) => (i === index ? { ...img, file, previewUrl: URL.createObjectURL(file) } : img)));
  }

  if (images.length === 0) return null;

  return (
    <div className="series-thumbs">
      {images.map((img, i) => (
        <div className="series-thumb" key={img.key}>
          <img src={img.previewUrl} alt="" />
          <div className={`series-label${i === 0 ? " first" : ""}`}>
            {i === 0 ? t("seriesFirstLabel") : tf("seriesNthLabel", i + 1)}
            {img.file && img.existing ? <span className="series-new"> · {t("seriesReplacedTag")}</span> : null}
            {img.file && !img.existing ? <span className="series-new"> · {t("seriesNewTag")}</span> : null}
          </div>
          <div className="series-tools">
            <button type="button" className="secondary" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t("seriesMoveEarlier")}>
              ←
            </button>
            <button
              type="button"
              className="secondary"
              disabled={i === images.length - 1}
              onClick={() => move(i, 1)}
              aria-label={t("seriesMoveLater")}
            >
              →
            </button>
            <button type="button" className="secondary danger" onClick={() => remove(i)} aria-label={t("seriesRemove")}>
              ✕
            </button>
          </div>
          {allowReplace && img.existing && (
            <>
              <button type="button" className="secondary series-replace" onClick={() => replaceInputs.current[img.key]?.click()}>
                {t("seriesReplace")}
              </button>
              <input
                type="file"
                accept="image/*"
                hidden
                ref={(el) => {
                  replaceInputs.current[img.key] = el;
                }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) replace(i, file);
                  e.target.value = "";
                }}
              />
            </>
          )}
        </div>
      ))}
    </div>
  );
}
