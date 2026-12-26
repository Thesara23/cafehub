export function googleCallbackMessage(code: string | null) {
  if (!code) return "";
  if (code === "account-link-required") return "An account with this email already exists. Sign in with your password, then link Google from Account settings.";
  if (code === "email-unverified") return "Google has not verified this email. Verify it with Google before linking an existing account.";
  if (code === "cancelled") return "Google sign-in was cancelled. You can try again.";
  return "Google sign-in could not be completed. Please try again.";
}
