"use client";
import { useLanguage } from "./language-provider";
export default function SignOut(){const {t}=useLanguage();return <button type="button" className="nav-button" onClick={async()=>{await fetch("/api/auth/logout",{method:"POST"});location.href="/"}}>{t("common.signOut")}</button>}
