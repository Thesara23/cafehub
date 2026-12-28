export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build") {
    const {
      assertEmailSenderMode,
      assertGoogleIdTokenVerifyMode,
      assertPaymentProviderConfig,
      assertProductionEmailSender,
      assertProductionRequiredSecrets,
      assertProductionSeedDisabled,
      assertStorageConfig,
    } = await import("./src/lib/environment");
    assertGoogleIdTokenVerifyMode();
    assertEmailSenderMode();
    assertStorageConfig();
    assertPaymentProviderConfig();
    assertProductionRequiredSecrets();
    assertProductionSeedDisabled();
    if (process.env.NODE_ENV === "production") {
      assertProductionEmailSender();
    }
  }
}
