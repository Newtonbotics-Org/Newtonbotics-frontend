const ROLE_ALIASES = Object.freeze({
  inventory_management: "inventory_manager",
});

const ROLE_DISPLAY_LABELS = Object.freeze({
  admin: "Admin",
  lab_president: "Lab President",
  lab_vice_president: "Lab Vice President",
  event_manager: "Event Manager",
  project_manager: "Project Manager",
  finance_manager: "Finance Manager",
  social_media_manager: "Social Media Manager",
  inventory_manager: "Inventory Manager",
  team_member: "Team Member",
  mentor: "Mentor",
  researcher: "Researcher",
  student: "Student",
  community: "Community",
});

export function normalizeRoleIdentifier(value) {
  const normalized = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  return ROLE_ALIASES[normalized] || normalized;
}

export function formatRoleLabel(value) {
  if (!value) return "";
  const canonical = normalizeRoleIdentifier(value);
  if (ROLE_DISPLAY_LABELS[canonical]) {
    return ROLE_DISPLAY_LABELS[canonical];
  }
  return String(value)
    .trim()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function formatSubroleList(subroles) {
  if (!Array.isArray(subroles) || subroles.length === 0) return null;
  const formatted = subroles
    .filter(Boolean)
    .map((item) => formatRoleLabel(item))
    .filter(Boolean);
  return formatted.length > 0 ? formatted.join(", ") : null;
}
