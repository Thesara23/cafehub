import nextEnv from "@next/env";
import { promptHiddenPassword, promptValue } from "./console-prompts";

type Options = { email?: string; name?: string; cafe?: string; addMembership: boolean };

function parseArgs(args: string[]): Options {
  const options: Options = { addMembership: false };
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === "--add-membership") { options.addMembership = true; continue; }
    if (arg === "--password" || arg.startsWith("--password=")) throw new Error("Password must be entered at the hidden prompt.");
    const key = arg === "--email" ? "email" : arg === "--name" ? "name" : arg === "--cafe" ? "cafe" : null;
    if (!key || !args[index + 1] || args[index + 1].startsWith("--")) throw new Error("Use --email, --name, --cafe, and optionally --add-membership.");
    options[key] = args[++index];
  }
  return options;
}

async function main() {
  nextEnv.loadEnvConfig(process.cwd());
  if (process.env.NODE_ENV === "production") throw new Error("Owner setup is development-only.");
  const { provisionCafeOwner } = await import("../src/lib/owner-provisioning");
  const options = parseArgs(process.argv.slice(2));
  const email = options.email ?? await promptValue("Email: ");
  const displayName = options.name ?? await promptValue("Display name: ");
  const cafeSlug = options.cafe ?? await promptValue("Café slug: ");
  const password = options.addMembership ? undefined : await promptHiddenPassword();
  const result = await provisionCafeOwner({ email, displayName, cafeSlug, password, addMembership: options.addMembership });
  console.log(`Owner ready: email=${result.email} cafe=${result.cafeSlug} userId=${result.userId}`);
}

main().catch(error => {
  if (error instanceof Error && "code" in error && typeof error.code === "string") console.error(`Owner setup refused: ${error.code}.`);
  else if (error instanceof Error && error.message === "Owner setup is development-only.") console.error("Owner setup refused: PRODUCTION.");
  else console.error("Owner setup failed. Check the database, input values, and café slug.");
  process.exitCode = 1;
});
