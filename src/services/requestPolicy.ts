import type { RequestStatus } from "../models/DonationRequest.js";
import type { UserRole } from "../models/User.js";

const allowedTransitions: Record<RequestStatus, RequestStatus[]> = {
  pending: ["inprogress"],
  inprogress: ["done", "canceled"],
  done: [],
  canceled: [],
};

export interface RequestStatusActor {
  id: string;
  role: UserRole;
}

export interface RequestStatusOwnership {
  requesterId: string;
  donorId?: string | null;
}

export function canViewRequesterEmail(
  actor: RequestStatusActor | null,
  ownership: RequestStatusOwnership,
): boolean {
  return Boolean(
    actor && (
      actor.role === "admin" ||
      actor.role === "volunteer" ||
      actor.id === ownership.requesterId ||
      actor.id === ownership.donorId
    ),
  );
}

export function isAllowedStatusTransition(current: RequestStatus, next: RequestStatus): boolean {
  return allowedTransitions[current].includes(next);
}

export function canActorChangeRequestStatus(
  actor: RequestStatusActor,
  ownership: RequestStatusOwnership,
  current: RequestStatus,
  next: RequestStatus,
): boolean {
  if (!isAllowedStatusTransition(current, next)) return false;
  if (actor.role !== "donor") return true;
  if (current === "pending") return next === "inprogress" && actor.id !== ownership.requesterId;
  return current === "inprogress" && (actor.id === ownership.requesterId || actor.id === ownership.donorId);
}
