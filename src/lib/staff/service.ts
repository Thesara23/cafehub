import { staffRepository, type StaffRole } from "./repository";

export class StaffServiceError extends Error {
  constructor(public readonly code: string, public readonly retryAfter?: number) { super(code); }
}

function memberView(member: Awaited<ReturnType<typeof staffRepository.list>>[number]) {
  return { membershipId: member.id, userId: member.userId, name: member.user.name, email: member.user.email, role: member.role, joinedAt: member.joinedAt.toISOString() };
}

export const staffService = {
  async list(cafeId: string) {
    return { members: (await staffRepository.list(cafeId)).map(memberView) };
  },
  async add(cafeId: string, actorId: string, email: string, role: StaffRole) {
    const now = Date.now();
    const windowStart = new Date(Math.floor(now / 3_600_000) * 3_600_000);
    const limit = await staffRepository.incrementAddRateLimit(actorId, windowStart);
    if (limit.count > 20) throw new StaffServiceError("RATE_LIMITED", Math.max(1, Math.ceil((windowStart.getTime() + 3_600_000 - now) / 1000)));
    const result = await staffRepository.add(cafeId, actorId, email.trim().toLowerCase(), role);
    if ("error" in result && typeof result.error === "string") throw new StaffServiceError(result.error);
    return memberView(result.membership);
  },
  async change(cafeId: string, membershipId: string, actorId: string, role: StaffRole) {
    const result = await staffRepository.change(cafeId, membershipId, actorId, role);
    if ("error" in result && typeof result.error === "string") throw new StaffServiceError(result.error);
    return memberView(result.membership);
  },
  async remove(cafeId: string, membershipId: string, actorId: string) {
    const result = await staffRepository.remove(cafeId, membershipId, actorId);
    if ("error" in result && typeof result.error === "string") throw new StaffServiceError(result.error);
    return { ok: result.removed };
  },
};
