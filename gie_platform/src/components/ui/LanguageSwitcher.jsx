import React, { useEffect, useRef, useState } from "react";
import { useLanguage } from "../../i18n/LanguageContext";
import { LANGUAGES } from "../../i18n/languages";
import "../../styles/language-switcher.css";

/** Sélecteur de langue (FR / EN / ES / PT / AR) — liste déroulante compacte. */
export default function LanguageSwitcher({ className = "" }) {
  const { language, setLanguage, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const current = LANGUAGES.find((l) => l.code === language) || LANGUAGES[0];

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      className={`lang-switcher ${className}`.trim()}
      dir="ltr"
      data-no-translate="true"
    >
      <button
        type="button"
        className={`lang-switcher__btn${open ? " is-open" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${t("common.language")} : ${current.name}`}
        onClick={() => setOpen((v) => !v)}
      >
        {current.label}
        <span className="lang-switcher__caret" aria-hidden />
      </button>
      {open ? (
        <ul className="lang-switcher__menu" role="listbox">
          {LANGUAGES.map((lang) => (
            <li key={lang.code} role="presentation">
              <button
                type="button"
                role="option"
                aria-selected={lang.code === language}
                title={lang.name}
                className={`lang-switcher__option${
                  lang.code === language ? " is-active" : ""
                }`}
                onClick={() => {
                  setLanguage(lang.code);
                  setOpen(false);
                }}
              >
                {lang.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
