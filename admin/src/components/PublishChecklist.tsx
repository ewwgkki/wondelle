import { CHECKLIST_ITEMS, type ChecklistKey, type ChecklistState } from "../lib/checklist";
import { useLanguage, type PlainTranslationKey } from "../lib/i18n";

const LABEL_KEYS: Record<ChecklistKey, PlainTranslationKey> = {
  noTextBurnedIn: "checklistNoTextBurnedIn",
  noAiArtifacts: "checklistNoAiArtifacts",
  portraitRatio: "checklistPortraitRatio",
  topSpace: "checklistTopSpace",
  signatureComposited: "checklistSignatureComposited",
  moderationPassed: "checklistModerationPassed",
};

export function PublishChecklist({
  state,
  onChange,
}: {
  state: ChecklistState;
  onChange: (next: ChecklistState) => void;
}) {
  const { t } = useLanguage();
  return (
    <fieldset className="checklist">
      <legend>{t("checklistLegend")}</legend>
      {CHECKLIST_ITEMS.map((item) => (
        <label key={item.key} className="checklist-item">
          <input
            type="checkbox"
            checked={state[item.key]}
            onChange={(e) => onChange({ ...state, [item.key]: e.target.checked })}
          />
          {t(LABEL_KEYS[item.key])}
        </label>
      ))}
    </fieldset>
  );
}
