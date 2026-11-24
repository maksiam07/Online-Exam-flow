import type { RoleName } from "@/lib/rbac/permissions";

/**
 * Rules for what an admin may do to an account. Pure, so they are unit-tested:
 * - nobody changes their own role or suspends themselves (no accidental lock-out);
 * - the last active admin can never be demoted or suspended;
 * - a role only changes while the account owns nothing tied to its current role (exams,
 *   questions, classes, attempts). Afterwards, create a new account and suspend the old one;
 *   otherwise e.g. a former teacher would still own exams but could no longer reach them.
 */

export type PolicyResult = { ok: true } | { ok: false; reason: string };

export type TargetAccount = {
  id: string;
  role: RoleName;
  status: "ACTIVE" | "SUSPENDED";
  /** Exams, banks, classes created, attempts or class memberships. */
  hasActivity: boolean;
};

const ALLOWED: PolicyResult = { ok: true };

export function canChangeRole(input: {
  actorId: string;
  target: TargetAccount;
  newRole: RoleName;
  activeAdmins: number;
}): PolicyResult {
  const { actorId, target, newRole, activeAdmins } = input;
  if (newRole === target.role) return { ok: false, reason: "The account already has this role." };
  if (target.id === actorId) return { ok: false, reason: "You cannot change your own role." };
  if (target.role === "ADMIN" && target.status === "ACTIVE" && activeAdmins <= 1) {
    return { ok: false, reason: "This is the only active administrator." };
  }
  if (target.hasActivity) {
    return {
      ok: false,
      reason:
        "This account already has exams, questions, classes or attempts, so its role cannot change. Create a new account for the new role instead.",
    };
  }
  return ALLOWED;
}

export function canSetStatus(input: {
  actorId: string;
  target: TargetAccount;
  suspend: boolean;
  activeAdmins: number;
}): PolicyResult {
  const { actorId, target, suspend, activeAdmins } = input;
  if (suspend && target.status === "SUSPENDED") {
    return { ok: false, reason: "The account is already suspended." };
  }
  if (!suspend && target.status === "ACTIVE") {
    return { ok: false, reason: "The account is already active." };
  }
  if (target.id === actorId) return { ok: false, reason: "You cannot suspend your own account." };
  if (suspend && target.role === "ADMIN" && activeAdmins <= 1) {
    return { ok: false, reason: "This is the only active administrator." };
  }
  return ALLOWED;
}

/** Days an invitation link stays valid. */
export const INVITE_TTL_DAYS = 7;
