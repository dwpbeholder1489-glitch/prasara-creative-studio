// The first release is intentionally owner-only. Open team UI separately from
// removing the database-side allowlist after a deliberate release review.
export const ownerOnly = () => process.env.CREATIVE_TEAM_ENABLED !== "true";
