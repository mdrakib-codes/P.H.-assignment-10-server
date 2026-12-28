import type { RequestHandler } from "express";
import { Types } from "mongoose";
import { z } from "zod";
import { DonationRequest } from "../models/DonationRequest.js";
import { Funding } from "../models/Funding.js";
import { User, userRoles, userStatuses } from "../models/User.js";
import { publicUser } from "../services/authService.js";

const updateUserSchema = z
  .object({
    role: z.enum(userRoles).optional(),
    status: z.enum(userStatuses).optional(),
  })
  .strict()
  .refine((input) => Object.keys(input).length > 0, "Provide a role or status to update.");

function readUserId(id: string | string[] | undefined): string | null {
  return typeof id === "string" && Types.ObjectId.isValid(id) ? id : null;
}

export const getAdminStats: RequestHandler = async (_req, res) => {
  const [totalUsers, totalDonors, totalRequests, fundingTotals] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ role: "donor", status: "active" }),
    DonationRequest.countDocuments(),
    Funding.aggregate<{ total: number }>([{ $group: { _id: null, total: { $sum: "$amount" } } }]),
  ]);
  res.json({
    stats: {
      totalUsers,
      totalDonors,
      totalRequests,
      totalFunding: fundingTotals[0]?.total ?? 0,
    },
  });
};

export const getUsers: RequestHandler = async (req, res) => {
  const status = typeof req.query.status === "string" ? z.enum(userStatuses).parse(req.query.status) : undefined;
  const users = await User.find(status ? { status } : {})
    .sort({ createdAt: -1 })
    .limit(500);
  res.json({ users: users.map(publicUser) });
};

export const updateUser: RequestHandler = async (req, res) => {
  const id = readUserId(req.params.id);
  if (!id) {
    res.status(400).json({ error: "Invalid user ID." });
    return;
  }
  if (id === req.userId?.toString()) {
    res.status(409).json({ error: "Administrators cannot change their own role or account status." });
    return;
  }

  const input = updateUserSchema.parse(req.body);
  const target = await User.findById(id);
  if (!target) {
    res.status(404).json({ error: "User not found." });
    return;
  }

  const removesActiveAdmin =
    target.role === "admin" &&
    target.status === "active" &&
    ((input.role !== undefined && input.role !== "admin") ||
      (input.status !== undefined && input.status !== "active"));
  if (removesActiveAdmin && (await User.countDocuments({ role: "admin", status: "active" })) <= 1) {
    res.status(409).json({ error: "The last active administrator cannot be demoted or blocked." });
    return;
  }

  Object.assign(target, input);
  await target.save();
  res.json({ user: publicUser(target) });
};
