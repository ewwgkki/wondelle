import { useEffect, useState, type FormEvent } from "react";
import type { Page } from "../App";
import { Layout } from "../components/Layout";
import { extractErrorMessage } from "../lib/errors";
import {
  fetchCompressionSettings,
  updateCompressionSettings,
  DEFAULT_COMPRESSION_SETTINGS,
  type CompressionSettings,
} from "../lib/compressionSettings";
import { useLanguage } from "../lib/i18n";

export function SettingsPage({ navigate }: { navigate: (page: Page) => void }) {
  const { t, tf } = useLanguage();
  const [settings, setSettings] = useState<CompressionSettings | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [status, setStatus] = useState<{ kind: "ok" | "error"; message: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchCompressionSettings()
      .then(setSettings)
      .catch((err) => setLoadError(extractErrorMessage(err)));
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setStatus(null);
    setSaving(true);
    try {
      await updateCompressionSettings(settings);
      setStatus({ kind: "ok", message: t("settingsSaveSuccess") });
    } catch (err) {
      setStatus({ kind: "error", message: `${t("saveFailedPrefix")}${extractErrorMessage(err)}` });
    } finally {
      setSaving(false);
    }
  }

  if (loadError) {
    return (
      <Layout subtitle={t("settingsSubtitle")} active="settings" navigate={navigate}>
        <div className="status error">
          {t("loadFailedPrefix")}
          {loadError}
        </div>
      </Layout>
    );
  }

  if (!settings) {
    return (
      <Layout subtitle={t("settingsSubtitle")} active="settings" navigate={navigate}>
        <div>{t("loadingText")}</div>
      </Layout>
    );
  }

  const previewLowerThanDisplay = settings.previewJpegQuality < settings.displayJpegQuality;

  return (
    <Layout subtitle={t("settingsSubtitle")} active="settings" navigate={navigate}>
      <form onSubmit={handleSubmit} style={{ maxWidth: 480 }}>
        <p>{t("settingsExplanation")}</p>
        <label>
          {t("previewQualityLabel")}
          <input
            type="number"
            min={1}
            max={100}
            required
            value={settings.previewJpegQuality}
            onChange={(e) => setSettings({ ...settings, previewJpegQuality: Number(e.target.value) })}
          />
        </label>
        <label>
          {t("displayQualityLabel")}
          <input
            type="number"
            min={1}
            max={100}
            required
            value={settings.displayJpegQuality}
            onChange={(e) => setSettings({ ...settings, displayJpegQuality: Number(e.target.value) })}
          />
        </label>
        {previewLowerThanDisplay && <div className="status error">{t("qualityWarning")}</div>}
        <button type="submit" disabled={saving}>
          {saving ? t("savingWord") : t("saveWord")}
        </button>
        {status && <div className={`status ${status.kind}`}>{status.message}</div>}
        <p>
          {tf(
            "settingsDefaultsNote",
            DEFAULT_COMPRESSION_SETTINGS.previewJpegQuality,
            DEFAULT_COMPRESSION_SETTINGS.displayJpegQuality,
          )}
        </p>
      </form>
    </Layout>
  );
}
