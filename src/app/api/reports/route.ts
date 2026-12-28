import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthorizationError, requireApprovedUser } from "@/lib/access";
import { ModerationReportError, moderationService } from "@/lib/moderation/service";

const schema = z.object({
  targetType: z.enum(["Cafe", "MenuItem", "User"]),
  targetId: z.string().trim().min(1).max(100),
  description: z.string().trim().min(10).max(1000),
}).strict();

export async function POST(request: Request) {
  try {
    const { id } = await requireApprovedUser(request);
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Report details are invalid." }, { status: 400 });
    try {
      const report = await moderationService.createReport(id, parsed.data);
      return NextResponse.json({ report }, { status: 201, headers: { "Cache-Control": "no-store" } });
    } catch (error) {
      if (error instanceof ModerationReportError) return NextResponse.json({ error: "The reported item was not found." }, { status: 404 });
      throw error;
    }
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.code }, { status: error.status });
    throw error;
  }
}
