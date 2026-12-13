import type { ReactNode } from "react";
import { supabase } from "../supabase";
import type { Page } from "../App";
import { useLanguage } from "../lib/i18n";

type LayoutProps = {
  subtitle: string;
  active: "upload" | "gallery" | "stats" | "messages" | "marks" | "settings" | "users";
  navigate: (page: Page) => void;
  children: ReactNode;
};

export function Layout({ subtitle, active, navigate, children }: LayoutProps) {
  const { language, setLanguage, t } = useLanguage();

  return (
    <>
      <header className="topbar">
        <div>
          <h1>{t("appTitle")}</h1>
          <p className="subtitle">{subtitle}</p>
        </div>
        <nav className="topbar-actions">
          <button
            className={`secondary${active === "upload" ? " active" : ""}`}
            onClick={() => navigate({ name: "upload" })}
          >
            {t("navUpload")}
          </button>
          <button
            className={`secondary${active === "gallery" ? " active" : ""}`}
            onClick={() => navigate({ name: "gallery" })}
          >
            {t("navGallery")}
          </button>
          <button
            className={`secondary${active === "marks" ? " active" : ""}`}
            onClick={() => navigate({ name: "marks" })}
          >
            {t("navMarks")}
          </button>
          <button
            className={`secondary${active === "stats" ? " active" : ""}`}
            onClick={() => navigate({ name: "stats" })}
          >
            {t("navStats")}
          </button>
          <button
            className={`secondary${active === "messages" ? " active" : ""}`}
            onClick={() => navigate({ name: "messages" })}
          >
            {t("navMessages")}
          </button>
          <button
            className={`secondary${active === "settings" ? " active" : ""}`}
            onClick={() => navigate({ name: "settings" })}
          >
            {t("navSettings")}
          </button>
          <button
            className={`secondary${active === "users" ? " active" : ""}`}
            onClick={() => navigate({ name: "users" })}
          >
            {t("navUsers")}
          </button>
          <button className="secondary" onClick={() => setLanguage(language === "zh" ? "en" : "zh")}>
            {language === "zh" ? "EN" : "中文"}
          </button>
          <button className="secondary" onClick={() => supabase.auth.signOut()}>
            {t("navLogout")}
          </button>
        </nav>
      </header>
      {children}
    </>
  );
}
