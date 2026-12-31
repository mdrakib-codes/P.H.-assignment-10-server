import assert from "node:assert/strict";
import { test } from "node:test";
import { canActorChangeRequestStatus, canViewRequesterEmail, isAllowedStatusTransition } from "../dist/services/requestPolicy.js";

const requester = { id: "requester", role: "donor" };
const assignedDonor = { id: "assigned", role: "donor" };
const anotherDonor = { id: "other", role: "donor" };
const ownership = { requesterId: requester.id, donorId: assignedDonor.id };

test("request status transitions follow the allowed lifecycle", () => {
  assert.equal(isAllowedStatusTransition("pending", "inprogress"), true);
  assert.equal(isAllowedStatusTransition("inprogress", "done"), true);
  assert.equal(isAllowedStatusTransition("inprogress", "canceled"), true);
  assert.equal(isAllowedStatusTransition("pending", "done"), false);
  assert.equal(isAllowedStatusTransition("done", "inprogress"), false);
  assert.equal(isAllowedStatusTransition("canceled", "done"), false);
});

test("donors may accept other requests but not their own", () => {
  assert.equal(canActorChangeRequestStatus(anotherDonor, ownership, "pending", "inprogress"), true);
  assert.equal(canActorChangeRequestStatus(requester, ownership, "pending", "inprogress"), false);
});

test("only the requester or assigned donor may finish or cancel", () => {
  for (const status of ["done", "canceled"]) {
    assert.equal(canActorChangeRequestStatus(requester, ownership, "inprogress", status), true);
    assert.equal(canActorChangeRequestStatus(assignedDonor, ownership, "inprogress", status), true);
    assert.equal(canActorChangeRequestStatus(anotherDonor, ownership, "inprogress", status), false);
  }
});

test("volunteers and administrators can apply valid transitions", () => {
  for (const role of ["volunteer", "admin"]) {
    assert.equal(canActorChangeRequestStatus({ id: role, role }, ownership, "pending", "inprogress"), true);
    assert.equal(canActorChangeRequestStatus({ id: role, role }, ownership, "inprogress", "done"), true);
    assert.equal(canActorChangeRequestStatus({ id: role, role }, ownership, "pending", "done"), false);
  }
});

test("requester email is visible only to the requester, assigned donor, and staff", () => {
  const baseOwnership = { requesterId: "requester", donorId: "assigned" };

  assert.equal(canViewRequesterEmail(requester, baseOwnership), true);
  assert.equal(canViewRequesterEmail(assignedDonor, baseOwnership), true);
  assert.equal(canViewRequesterEmail(anotherDonor, baseOwnership), false);
  assert.equal(canViewRequesterEmail({ id: "volunteer", role: "volunteer" }, baseOwnership), true);
  assert.equal(canViewRequesterEmail({ id: "admin", role: "admin" }, baseOwnership), true);
  assert.equal(canViewRequesterEmail(null, baseOwnership), false);
});
