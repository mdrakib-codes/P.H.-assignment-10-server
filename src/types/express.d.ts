import type { HydratedDocument, Types } from "mongoose";
import type { UserDocument } from "../models/User.js";

declare global {
  namespace Express {
    interface Request {
      userId?: Types.ObjectId;
      user?: HydratedDocument<UserDocument>;
    }
  }
}

export {};
