export const resetRequestMessage = "If an account exists for that email, password reset instructions will be sent.";

export function loginFailureMessage(status: number, retryAfter: string | null, error?: string) {
  if (status === 429) {
    const seconds = Number(retryAfter);
    return Number.isFinite(seconds) && seconds > 0
      ? `Too many sign-in attempts. Try again in ${Math.ceil(seconds)} seconds.`
      : "Too many sign-in attempts. Please wait before trying again.";
  }
  return error || "Sign in failed.";
}
