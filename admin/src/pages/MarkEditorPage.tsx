import type { Page } from "../App";
import { Layout } from "../components/Layout";
import { MarkEditor } from "../components/MarkEditor";
import { useLanguage } from "../lib/i18n";

export function MarkEditorPage({ navigate }: { navigate: (page: Page) => void }) {
  const { t } = useLanguage();
  return (
    <Layout subtitle={t("marksSubtitle")} active="marks" navigate={navigate}>
      <MarkEditor />
    </Layout>
  );
}
