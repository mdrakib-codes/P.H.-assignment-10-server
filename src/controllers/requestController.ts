import type { RequestHandler } from "express";
import { Types } from "mongoose";
import { z } from "zod";
import { DonationRequest, requestStatuses, type DonationRequestDocument, type RequestStatus } from "../models/DonationRequest.js";
import { bloodGroups, type UserDocument } from "../models/User.js";

type RequesterSummary = Pick<UserDocument, "name" | "email"> & { _id: Types.ObjectId };
type DonorSummary = Pick<UserDocument, "name"> & { _id: Types.ObjectId };
type PopulatedRequest = Pick<
  DonationRequestDocument,
  | "recipientName"
  | "recipientDistrict"
  | "recipientUpazila"
  | "address"
  | "hospital"
  | "bloodGroup"
  | "donationDate"
  | "donationTime"
  | "requestMessage"
  | "status"
  | "createdAt"
> & {
  _id: Types.ObjectId;
  requester: RequesterSummary;
  donor: DonorSummary | null;
};

const dateOnlySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, "Enter a valid donation date.");

const requestFields = {
  recipientName: z.string().trim().min(2).max(100),
  recipientDistrict: z.string().trim().min(2).max(100),
  recipientUpazila: z.string().trim().min(2).max(100),
  address: z.string().trim().min(2).max(300),
  hospital: z.string().trim().min(2).max(160),
  bloodGroup: z.enum(bloodGroups),
  donationDate: dateOnlySchema,
  donationTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "Enter a valid 24-hour time."),
  requestMessage: z.string().trim().min(2).max(1000),
};

const createRequestSchema = z.object(requestFields).strict();
const updateRequestSchema = z
  .object({
    recipientName: requestFields.recipientName.optional(),
    recipientDistrict: requestFields.recipientDistrict.optional(),
    recipientUpazila: requestFields.recipientUpazila.optional(),
    address: requestFields.address.optional(),
    hospital: requestFields.hospital.optional(),
    bloodGroup: requestFields.bloodGroup.optional(),
    donationDate: requestFields.donationDate.optional(),
    donationTime: requestFields.donationTime.optional(),
    requestMessage: requestFields.requestMessage.optional(),
  })
  .strict()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one request field to update.");
const statusSchema = z.object({ status: z.enum(requestStatuses) }).strict();

function serializeRequest(request: PopulatedRequest, includeRequesterEmail: boolean) {
  const result = {
    id: request._id.toString(),
    requesterId: request.requester._id.toString(),
    requesterName: request.requester.name,
    recipientName: request.recipientName,
    recipientDistrict: request.recipientDistrict,
    recipientUpazila: request.recipientUpazila,
    address: request.address,
    hospital: request.hospital,
    bloodGroup: request.bloodGroup,
    donationDate: request.donationDate,
    donationTime: request.donationTime,
    requestMessage: request.requestMessage,
    status: request.status,
    createdAt: request.createdAt.toISOString(),
    ...(request.donor ? { donorId: request.donor._id.toString(), donorName: request.donor.name } : {}),
  };
  return {
    ...result,
    requesterEmail: includeRequesterEmail ? request.requester.email : "",
  };
}

function requestId(req: Parameters<RequestHandler>[0], res: Parameters<RequestHandler>[1]): string | null {
  const id = req.params.id;
  if (typeof id !== "string" || !Types.ObjectId.isValid(id)) {
    res.status(400).json({ error: "Invalid request ID." });
    return null;
  }
  return id;
}

export const listRequests: RequestHandler = async (req, res) => {
  const canViewAll = req.user?.role === "admin" || req.user?.role === "volunteer";
  const requestedStatus = typeof req.query.status === "string" ? z.enum(requestStatuses).parse(req.query.status) : undefined;
  if (!canViewAll && requestedStatus && requestedStatus !== "pending") {
    res.status(403).json({ error: "Only administrators and volunteers can browse non-pending requests." });
    return;
  }

  const filter: Record<string, unknown> = canViewAll ? {} : { status: "pending" };
  if (canViewAll && requestedStatus) filter.status = requestedStatus;
  if (typeof req.query.bloodGroup === "string") {
    filter.bloodGroup = z.enum(bloodGroups).parse(req.query.bloodGroup);
  }
  for (const [queryKey, field] of [
    ["district", "recipientDistrict"],
    ["upazila", "recipientUpazila"],
  ] as const) {
    const value = req.query[queryKey];
    if (typeof value === "string" && value.trim()) {
      filter[field] = { $regex: value.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
    }
  }

  const documents = await DonationRequest.find(filter)
    .sort({ donationDate: 1, createdAt: -1 })
    .limit(100)
    .populate<{ requester: RequesterSummary; donor: DonorSummary | null }>("requester", "name email")
    .populate<{ requester: RequesterSummary; donor: DonorSummary | null }>("donor", "name");
  const requests = documents.map((request) => serializeRequest(request, Boolean(req.user)));
  res.json({ requests });
};

export const listMyRequests: RequestHandler = async (req, res) => {
  const documents = await DonationRequest.find({ requester: req.userId })
    .sort({ createdAt: -1 })
    .populate<{ requester: RequesterSummary; donor: DonorSummary | null }>("requester", "name email")
    .populate<{ requester: RequesterSummary; donor: DonorSummary | null }>("donor", "name");
  res.json({ requests: documents.map((request) => serializeRequest(request, true)) });
};

export const getRequest: RequestHandler = async (req, res) => {
  const id = requestId(req, res);
  if (!id) return;
  const request = await DonationRequest.findById(id)
    .populate<{ requester: RequesterSummary; donor: DonorSummary | null }>("requester", "name email")
    .populate<{ requester: RequesterSummary; donor: DonorSummary | null }>("donor", "name");
  if (!request) {
    res.status(404).json({ error: "Donation request not found." });
    return;
  }

  const userId = req.userId?.toString();
  const isOwner = request.requester._id.toString() === userId;
  const isAssignedDonor = request.donor?._id.toString() === userId;
  const canView = req.user?.role === "admin" || req.user?.role === "volunteer" || isOwner || isAssignedDonor ||
    (req.user?.role === "donor" && request.status === "pending");
  if (!canView) {
    res.status(403).json({ error: "You do not have permission to view this request." });
    return;
  }
  res.json({ request: serializeRequest(request, true) });
};

export const createRequest: RequestHandler = async (req, res) => {
  const input = createRequestSchema.parse(req.body);
  const request = await DonationRequest.create({ ...input, requester: req.userId });
  const populated = await DonationRequest.findById(request._id)
    .populate<{ requester: RequesterSummary; donor: DonorSummary | null }>("requester", "name email")
    .populate<{ requester: RequesterSummary; donor: DonorSummary | null }>("donor", "name");
  if (!populated) throw new Error("Created request could not be loaded.");
  res.status(201).json({ request: serializeRequest(populated, true) });
};

export const updateRequest: RequestHandler = async (req, res) => {
  const id = requestId(req, res);
  if (!id) return;
  const input = updateRequestSchema.parse(req.body);
  const request = await DonationRequest.findById(id);
  if (!request) {
    res.status(404).json({ error: "Donation request not found." });
    return;
  }
  const isOwner = request.requester.toString() === req.userId?.toString();
  if (req.user?.role !== "admin" && (!isOwner || request.status !== "pending")) {
    res.status(403).json({ error: "Only the requester can edit a pending request." });
    return;
  }
  Object.assign(request, input);
  await request.save();
  const populated = await DonationRequest.findById(request._id)
    .populate<{ requester: RequesterSummary; donor: DonorSummary | null }>("requester", "name email")
    .populate<{ requester: RequesterSummary; donor: DonorSummary | null }>("donor", "name");
  if (!populated) throw new Error("Updated request could not be loaded.");
  res.json({ request: serializeRequest(populated, true) });
};

export const deleteRequest: RequestHandler = async (req, res) => {
  const id = requestId(req, res);
  if (!id) return;
  const request = await DonationRequest.findById(id);
  if (!request) {
    res.status(404).json({ error: "Donation request not found." });
    return;
  }
  const isOwner = request.requester.toString() === req.userId?.toString();
  if (req.user?.role !== "admin" && (!isOwner || request.status !== "pending")) {
    res.status(403).json({ error: "Only the requester can delete a pending request." });
    return;
  }
  await request.deleteOne();
  res.status(204).end();
};

const allowedTransitions: Record<RequestStatus, RequestStatus[]> = {
  pending: ["inprogress"],
  inprogress: ["done", "canceled"],
  done: [],
  canceled: [],
};

export const updateRequestStatus: RequestHandler = async (req, res) => {
  const id = requestId(req, res);
  if (!id) return;
  const { status } = statusSchema.parse(req.body);
  const request = await DonationRequest.findById(id);
  if (!request) {
    res.status(404).json({ error: "Donation request not found." });
    return;
  }
  if (!allowedTransitions[request.status].includes(status)) {
    res.status(409).json({ error: `A request cannot transition from ${request.status} to ${status}.` });
    return;
  }

  if (req.user?.role === "donor") {
    const isRequester = request.requester.toString() === req.userId?.toString();
    const isAssignedDonor = request.donor?.toString() === req.userId?.toString();
    if (request.status === "pending" && (status !== "inprogress" || isRequester)) {
      res.status(403).json({ error: "Only another active donor can accept a pending request." });
      return;
    }
    if (request.status === "inprogress" && !isAssignedDonor) {
      res.status(403).json({ error: "Only the assigned donor can finish or cancel this request." });
      return;
    }
    if (request.status === "pending") request.donor = req.userId ?? null;
  } else if (request.status === "pending") {
    request.donor = null;
  }

  request.status = status;
  await request.save();
  const populated = await DonationRequest.findById(request._id)
    .populate<{ requester: RequesterSummary; donor: DonorSummary | null }>("requester", "name email")
    .populate<{ requester: RequesterSummary; donor: DonorSummary | null }>("donor", "name");
  if (!populated) throw new Error("Updated request could not be loaded.");
  res.json({ request: serializeRequest(populated, true) });
};
