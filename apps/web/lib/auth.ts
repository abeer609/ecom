import { ac, roles } from "@ecom/shared";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import {
  APIError,
  createAuthMiddleware,
  getAuthoritativeSessionFromCtx,
  getOAuthState,
} from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { admin } from "better-auth/plugins/admin";
import { jwt } from "better-auth/plugins/jwt";
import { betterAuth } from "better-auth";
import { MongoClient } from "mongodb";
import {
  buildJwtPayload,
  isSelfAdminMutation,
  resolveOAuthSignupRole,
  resolveSignupRole,
  SELF_ADMIN_MUTATION_PATHS,
} from "./auth-policy";

const client = new MongoClient(
  process.env.MONGODB_URI ?? "mongodb://localhost:27017",
);
const db = client.db(process.env.MONGODB_DB);

export const auth = betterAuth({
  emailAndPassword: {
    enabled: true,
  },
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID as string,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
    },
  },
  account: {
    accountLinking: {
      enabled: true,
      trustedProviders: ["google"],
    },
  },
  database: mongodbAdapter(db, {
    client,
  }),
  plugins: [
    admin({
      ac,
      roles,
      defaultRole: "user",
    }),
    jwt({
      jwt: {
        expirationTime: "15m",
        definePayload: ({ user }) => buildJwtPayload(user),
      },
    }),
    nextCookies(),
  ],
  databaseHooks: {
    user: {
      create: {
        before: async (user, ctx) => {
          const signupRole = resolveSignupRole(ctx?.path, ctx?.body);
          if (signupRole) return { data: { ...user, role: signupRole } };

          if (ctx?.path === "/callback/:id") {
            const oauthRole = resolveOAuthSignupRole(await getOAuthState());
            if (oauthRole) return { data: { ...user, role: oauthRole } };
          }
        },
      },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (!SELF_ADMIN_MUTATION_PATHS.includes(ctx.path)) return;

      const session = await getAuthoritativeSessionFromCtx(ctx);
      if (!session?.user) return;

      const body = ctx.body as { userId?: string } | undefined;
      if (isSelfAdminMutation(ctx.path, body, session.user.id)) {
        throw APIError.from("BAD_REQUEST", {
          code: "SELF_ADMIN_MUTATION_NOT_ALLOWED",
          message: "Admins cannot change their own role or ban themselves.",
        });
      }
    }),
  },
});
