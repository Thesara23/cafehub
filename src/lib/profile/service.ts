import { profileRepository } from "./repository";

export class ProfileInputError extends Error {
  constructor() { super("INVALID_DISPLAY_NAME"); }
}

function toProfile(user: NonNullable<Awaited<ReturnType<typeof profileRepository.findByUserId>>>) {
  const memberships = user.cafeMemberships.map(membership => ({
    cafeId: membership.cafeId,
    cafeName: membership.cafe.name,
    cafeSlug: membership.cafe.slug,
    role: membership.role,
  })).sort((a, b) => a.cafeName.localeCompare(b.cafeName) || a.role.localeCompare(b.role));
  return {
    id: user.id,
    displayName: user.name,
    email: user.email,
    emailVerified: user.emailVerifiedAt !== null,
    platformRole: user.platformRole,
    avatarUrl: user.avatar ? `/api/users/${user.id}/avatar` : null,
    memberships,
  };
}

export const profileService = {
  async getProfile(userId: string) {
    const user = await profileRepository.findByUserId(userId);
    return user ? toProfile(user) : null;
  },
  async updateDisplayName(userId: string, displayName: string) {
    const name = displayName.trim();
    if (name.length < 1 || name.length > 60) throw new ProfileInputError();
    return toProfile(await profileRepository.updateDisplayName(userId, name));
  },
};
