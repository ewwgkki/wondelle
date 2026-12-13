import { useState, type FormEvent } from "react";
import { supabase } from "../supabase";
import { extractErrorMessage } from "../lib/errors";
import { useLanguage } from "../lib/i18n";

export function LoginPage() {
  const { language, setLanguage, t } = useLanguage();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setSubmitting(false);
    if (error) setError(extractErrorMessage(error));
  }

  return (
    <>
      <header className="topbar">
        <div>
          <h1>{t("appTitle")}</h1>
          <p className="subtitle">{t("loginSubtitle")}</p>
        </div>
        <nav className="topbar-actions">
          <button className="secondary" onClick={() => setLanguage(language === "zh" ? "en" : "zh")}>
            {language === "zh" ? "EN" : "中文"}
          </button>
        </nav>
      </header>
      <form onSubmit={handleSubmit}>
        <label>
          {t("emailLabel")}
          <input
            type="email"
            required
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          {t("passwordLabel")}
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && (
          <div className="status error">
            {t("loginFailedPrefix")}
            {error}
          </div>
        )}
        <button type="submit" disabled={submitting}>
          {t("loginButton")}
        </button>
      </form>
    </>
  );
}
