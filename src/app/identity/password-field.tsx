"use client";

import { useEffect, useId, useRef, useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";
import { t as translate, type MessageKey } from "@/lib/i18n";
import { useOptionalLanguage } from "../language-provider";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  label: string;
};

export function nextPasswordVisibility(visible: boolean) {
  return !visible;
}

export function passwordInputType(visible: boolean) {
  return visible ? "text" : "password";
}

export function passwordVisibilityMessageKey(visible: boolean): MessageKey {
  return visible ? "password.hide" : "password.show";
}

export function hidePasswordFields(form: Pick<HTMLFormElement, "querySelectorAll">) {
  form.querySelectorAll<HTMLInputElement>("input[data-password-field]").forEach(input => { input.type = "password"; });
}

export default function PasswordField({ label, id, className, ...inputProps }: Props) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const inputRef = useRef<HTMLInputElement>(null);
  const [visible, setVisible] = useState(false);
  const language = useOptionalLanguage();
  const ariaLabel = language?.t(passwordVisibilityMessageKey(visible)) ?? translate(passwordVisibilityMessageKey(visible), "fa");

  useEffect(() => {
    const form = inputRef.current?.form;
    if (!form) return;
    const hide = () => setVisible(false);
    form.addEventListener("submit", hide);
    return () => form.removeEventListener("submit", hide);
  }, []);

  return <label className="field password-field" htmlFor={inputId}>
    <span>{label}</span>
    <span className="password-field__control">
      <input {...inputProps} id={inputId} ref={inputRef} className={["password-field__input", className].filter(Boolean).join(" ")} data-password-field type={passwordInputType(visible)}/>
      <button
        type="button"
        className="password-field__toggle"
        aria-pressed={visible}
        aria-controls={inputId}
        aria-label={ariaLabel}
        onClick={() => { setVisible(value => nextPasswordVisibility(value)); inputRef.current?.focus(); }}
      >
        <span key={visible ? "visible" : "hidden"} className="password-field__icon" aria-hidden="true">
          {visible ? <EyeOff size={19} strokeWidth={2} focusable="false"/> : <Eye size={19} strokeWidth={2} focusable="false"/>}
        </span>
      </button>
    </span>
  </label>;
}
