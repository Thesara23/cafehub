"use client";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import GoogleAccess from "../google-access";
import { loginFailureMessage } from "@/lib/identity/messages";

export default function Login() {
  const [error, setError] = useState("");
  const [pendingToken, setPendingToken] = useState("");
  const router = useRouter();
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("twoFactor") === "required") {
      setPendingToken("cookie");
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const response = pendingToken
        ? await fetch("/api/auth/two-factor/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...(pendingToken === "cookie" ? {} : { pendingToken }), code: data.code }) })
        : await fetch("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
      const result = await response.json();
      if (response.status === 202 && result.twoFactorRequired) {
        setPendingToken(result.pendingToken);
        return;
      }
      if (response.ok) router.push("/");
      else setError(pendingToken ? "That code was not accepted. Try again." : loginFailureMessage(response.status, response.headers.get("Retry-After"), result.error));
    } catch {
      setError("Unable to reach the server. Check your connection and try again.");
    }
  }
  return <main className="wrap"><form className="formcard" onSubmit={submit}><div className="eyebrow">Welcome back</div><h1>{pendingToken ? "Verify it’s you" : "Sign in"}</h1><p className="small">{pendingToken ? "Enter an authenticator code or a recovery code." : "Your next good cup is just around the corner."}</p>{error && <p className="notice error" role="alert">{error}</p>}{pendingToken ? <><label className="field">Authenticator or recovery code<input name="code" required minLength={6} maxLength={64} autoComplete="one-time-code"/></label><button className="btn">Verify and sign in</button><button type="button" className="btn secondary" onClick={() => { setPendingToken(""); setError(""); }}>Back to password</button></> : <><label className="field">Email<input type="email" name="email" required autoComplete="email" maxLength={254}/></label><label className="field">Password<input type="password" name="password" required autoComplete="current-password" maxLength={128}/></label><button className="btn">Sign in</button><GoogleAccess/><p className="small" style={{ marginTop: 18 }}>Forgot your password? <Link href="/forgot-password">Reset it</Link></p><p className="small">New to CaféHub? <Link href="/register">Create an account</Link></p></>}</form></main>;
}
