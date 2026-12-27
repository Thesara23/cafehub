export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build") {
    const { assertEmailSenderMode, assertGoogleIdTokenVerifyMode, assertProductionEmailSender, assertStorageConfig } = await import("./src/lib/environment");
    assertGoogleIdTokenVerifyMode();
    assertEmailSenderMode();
    assertStorageConfig();
    if (process.env.NODE_ENV === "production") {
      assertProductionEmailSender();
      const key = Buffer.from(process.env.CAFEHUB_IDENTITY_ENCRYPTION_KEY || "", "base64");
      if (key.length !== 32) throw new Error("Production requires a 32-byte CAFEHUB_IDENTITY_ENCRYPTION_KEY.");
    }
  }
}
