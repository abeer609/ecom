import mongoose from "mongoose";

export async function connectDb(uri: string, dbName: string): Promise<void> {
  await mongoose.connect(uri, { dbName });
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect();
}

export function isDbConnected(): boolean {
  return mongoose.connection.readyState === 1;
}
