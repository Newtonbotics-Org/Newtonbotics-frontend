const ALLOWED_STUDENT_PLUS_ROLES = new Set([
  "student",
  "team_member",
  "mentor",
  "researcher",
  "admin",
]);

function idOf(value) {
  if (!value) return "";
  if (typeof value === "object") return String(value._id || value.id || "");
  return String(value);
}

/**
 * Mirrors backend `requireStudent` + `requireProjectTeamMember` for UI gating.
 * Backend remains the authoritative enforcement boundary.
 */
export function getProjectInventoryAccessState({ isAuthenticated, user, project }) {
  if (!isAuthenticated || !user) {
    return { allowed: false, reason: "unauthenticated" };
  }

  if (!ALLOWED_STUDENT_PLUS_ROLES.has(user.role)) {
    return { allowed: false, reason: "forbidden" };
  }

  const permissions = Array.isArray(user.permissions) ? user.permissions : [];
  if (user.role === "admin" || permissions.includes("system:admin")) {
    return { allowed: true, reason: "authorized" };
  }

  if (!project) {
    return { allowed: true, reason: "pending_project" };
  }

  const userId = idOf(user);
  if (!userId) {
    return { allowed: false, reason: "forbidden" };
  }

  if (idOf(project.teamLeaderId) === userId || idOf(project.mentorId) === userId) {
    return { allowed: true, reason: "authorized" };
  }

  const isMember = Array.isArray(project.teamMembers)
    && project.teamMembers.some((member) => idOf(member?.userId ?? member) === userId);

  return isMember
    ? { allowed: true, reason: "authorized" }
    : { allowed: false, reason: "forbidden" };
}

export function classifyProjectInventoryError(error) {
  const status = Number(error?.status || 0);
  const message = String(error?.message || "");
  const lower = message.toLowerCase();

  if (
    status === 401
    || lower.includes("authentication required")
    || lower.includes("no refresh token")
    || lower.includes("session expired")
  ) {
    return "unauthenticated";
  }

  if (status === 403 || lower.includes("access denied") || lower.includes("not a member")) {
    return "forbidden";
  }

  return "error";
}
