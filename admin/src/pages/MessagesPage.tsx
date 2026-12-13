import { useEffect, useState } from "react";
import { supabase } from "../supabase";
import type { Page } from "../App";
import { Layout } from "../components/Layout";
import { extractErrorMessage } from "../lib/errors";
import { useLanguage } from "../lib/i18n";

type ContactMessage = {
  id: string;
  message: string;
  created_at: string;
};

export function MessagesPage({ navigate }: { navigate: (page: Page) => void }) {
  const { t } = useLanguage();
  const [rows, setRows] = useState<ContactMessage[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    const { data, error } = await supabase
      .from("contact_messages")
      .select("id, message, created_at")
      .order("created_at", { ascending: false });
    if (error) {
      setError(extractErrorMessage(error));
      return;
    }
    setError(null);
    setRows(data as ContactMessage[]);
  }

  async function handleDelete(id: string) {
    const confirmed = window.confirm(t("messageDeleteConfirm"));
    if (!confirmed) return;
    setDeletingId(id);
    const { error } = await supabase.from("contact_messages").delete().eq("id", id);
    setDeletingId(null);
    if (error) {
      setError(extractErrorMessage(error));
      return;
    }
    setRows((prev) => (prev ? prev.filter((r) => r.id !== id) : prev));
  }

  if (error) {
    return (
      <Layout subtitle={t("messagesSubtitle")} active="messages" navigate={navigate}>
        <div className="status error">
          {t("loadFailedPrefix")}
          {error}
        </div>
      </Layout>
    );
  }

  if (!rows) {
    return (
      <Layout subtitle={t("messagesSubtitle")} active="messages" navigate={navigate}>
        <div>{t("loadingText")}</div>
      </Layout>
    );
  }

  if (rows.length === 0) {
    return (
      <Layout subtitle={t("messagesSubtitle")} active="messages" navigate={navigate}>
        <div>{t("messagesNone")}</div>
      </Layout>
    );
  }

  return (
    <Layout subtitle={t("messagesSubtitle")} active="messages" navigate={navigate}>
      <div className="gallery-list">
        {rows.map((row) => (
          <div key={row.id} className="gallery-row">
            <div className="gallery-info">
              <div className="manage-date">{new Date(row.created_at).toLocaleString("zh-CN")}</div>
              <div className="manage-title" style={{ whiteSpace: "pre-wrap" }}>
                {row.message}
              </div>
            </div>
            <div className="gallery-actions">
              <button
                className="secondary danger"
                onClick={() => handleDelete(row.id)}
                disabled={deletingId === row.id}
              >
                {deletingId === row.id ? t("deletingButton") : t("deleteButton")}
              </button>
            </div>
          </div>
        ))}
      </div>
    </Layout>
  );
}
