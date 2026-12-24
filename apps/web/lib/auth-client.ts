import { ac, roles } from "@ecom/shared";
import { adminClient, jwtClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient({
  plugins: [adminClient({ ac, roles }), jwtClient()],
});
