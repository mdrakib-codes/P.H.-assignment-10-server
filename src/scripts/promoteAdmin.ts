import { z } from "zod";
import { betterAuthMongoClient, connectDatabase, isDatabaseConnected } from "../config/database.js";
import { User } from "../models/User.js";

async function promoteAdmin(): Promise<void> {
  const parsedEmail = z.email().safeParse(process.argv[2]?.trim().toLowerCase());
  if (!parsedEmail.success) {
    throw new Error("Usage: npm run admin:promote -- existing-user@example.com");
  }

  await connectDatabase();
  if (!isDatabaseConnected()) {
    throw new Error("MongoDB is not connected. Configure MONGODB_URI before promoting an administrator.");
  }
  const user = await User.findOneAndUpdate(
    { email: parsedEmail.data },
    { $set: { role: "admin", status: "active" } },
    { new: true, runValidators: true },
  );
  if (!user) throw new Error("No existing account matches that email. Register the account before promotion.");
  console.info(`Administrator role assigned to ${user.email}.`);
}

try {
  await promoteAdmin();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Administrator promotion failed.");
  process.exitCode = 1;
} finally {
  const { default: mongoose } = await import("mongoose");
  await mongoose.disconnect();
  await betterAuthMongoClient?.close();
}
