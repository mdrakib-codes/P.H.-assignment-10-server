import type { RequestHandler } from "express";
import { z } from "zod";
import { User, bloodGroups } from "../models/User.js";
import { isSafeAvatarUrl } from "../services/avatarUrl.js";

const searchSchema = z.object({
  bloodGroup: z.enum(bloodGroups),
  district: z.string().trim().min(1).max(100),
  upazila: z.string().trim().min(1).max(100),
});

export const searchDonors: RequestHandler = async (req, res) => {
  const { bloodGroup, district, upazila } = searchSchema.parse(req.query);
  const donors = await User.find({
    role: "donor",
    status: "active",
    bloodGroup,
    district: { $regex: `^${district.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" },
    upazila: { $regex: `^${upazila.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" },
  })
    .select("name bloodGroup district upazila avatarUrl")
    .sort({ name: 1 })
    .lean();

  res.json({
    donors: donors.map((donor) => ({
      id: donor._id.toString(),
      name: donor.name,
      bloodGroup: donor.bloodGroup,
      district: donor.district,
      upazila: donor.upazila,
      ...(isSafeAvatarUrl(donor.avatarUrl) ? { avatarUrl: donor.avatarUrl } : {}),
    })),
  });
};
