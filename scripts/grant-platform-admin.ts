import nextEnv from "@next/env";
import { promptHiddenPassword, promptValue } from "./console-prompts";

function parseArgs(args: string[]) {
  const email = args[0];
  if (!email || email.startsWith("--")) throw new Error("Usage: db:grant-admin <email> [--create [display name] | --repair].");
  let create = false;
  let repair = false;
  let displayName: string | undefined;
  for (let index = 1; index < args.length; index++) {
    const arg = args[index];
    if (arg === "--create") {
      create = true;
      if (args[index + 1] && !args[index + 1].startsWith("--")) displayName = args[++index];
      continue;
    }
    if (arg === "--repair") { repair = true; continue; }
    if (arg === "--password" || arg.startsWith("--password=")) throw new Error("Password must be entered at the hidden prompt.");
    throw new Error("Usage: db:grant-admin <email> [--create [display name] | --repair].");
  }
  if (create && repair) throw new Error("Choose either --create or --repair.");
  return { email, create, repair, displayName };
}

async function main() {
  nextEnv.loadEnvConfig(process.cwd());
  const { platformAdminService } = await import("../src/lib/platform-admin/service");
  const options = parseArgs(process.argv.slice(2));
  const target = await platformAdminService.findGrantTarget(options.email);
  if (process.env.NODE_ENV === "production" && !target?.twoFactorEnabledAt) throw Object.assign(new Error("PRODUCTION_2FA_REQUIRED"), { code: "PRODUCTION_2FA_REQUIRED" });
  let displayName = options.displayName;
  let password: string | undefined;
  if (options.create && !target) {
    displayName ??= await promptValue("Display name: ");
    password = await promptHiddenPassword();
  }
  const result = await platformAdminService.grantAdmin({ email: options.email, create: options.create, repair: options.repair, displayName, password });
  console.log(`email=${result.email} userId=${result.userId} platformRole=${result.platformRole} approvalStatus=${result.approvalStatus} activePermissions=${result.activePermissionCount}`);
}

main().catch(error => {
  if (error instanceof Error && "code" in error && typeof error.code === "string") console.error(`Admin grant refused: ${error.code}.`);
  else console.error("Admin grant failed. Check the email, account option, and database connection.");
  process.exitCode = 1;
});
