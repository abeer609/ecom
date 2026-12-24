import type { Types } from "mongoose";
import { User } from "../models/User.js";

export interface BanFields {
  banned?: boolean | null;
  banExpires?: Date | null;
}

export function isBanned(user: BanFields, now: Date = new Date()) {
  if (!user.banned) return false;
  if (user.banExpires && user.banExpires.getTime() <= now.getTime()) {
    return false;
  }
  return true;
}

export async function getBannedUserIds(
  now: Date = new Date(),
): Promise<Types.ObjectId[]> {
  const users = await User.find({ banned: true })
    .select("_id banned banExpires")
    .lean();

  return users.filter((user) => isBanned(user, now)).map((user) => user._id);
}
