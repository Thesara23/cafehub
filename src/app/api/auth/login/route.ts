import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { createSession, signSession } from "@/lib/auth";

const schema = z.object({
  email: z.email().transform(v => v.toLowerCase()),
  password: z.string().min(1).max(200),
  client: z.literal("mobile").optional(),
});

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid email and password." }, { status: 400 });
  const { email, password, client } = parsed.data;
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !await bcrypt.compare(password, user.passwordHash)) {
    return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
  }
  const profile = { id: user.id, name: user.name };
  if (client === "mobile") {
    return NextResponse.json({ ...profile, token: await signSession(user.id) }, {
      headers: { "Cache-Control": "no-store" },
    });
  }
  await createSession(user.id);
  return NextResponse.json(profile);
}
