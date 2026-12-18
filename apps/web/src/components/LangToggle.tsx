import { useI18n } from "../lib/i18n";

export function LangToggle({ className = "" }: { className?: string }) {
  const { toggle, t, lang } = useI18n();
  return (
    <button
      type="button"
      className={`lang-toggle ${className}`.trim()}
      onClick={toggle}
      aria-label={lang === "en" ? "Switch to Arabic" : "Switch to English"}
    >
      {t("languageSwitch")}
    </button>
  );
}
