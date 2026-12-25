import { PrismaClient } from "@prisma/client";
import { seedDevelopment } from "./fixtures";
const prisma = new PrismaClient();
seedDevelopment(prisma).catch(() => { console.error("Development seed refused or failed; no credentials logged."); process.exitCode = 1; }).finally(() => prisma.$disconnect());
