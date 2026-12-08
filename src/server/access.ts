import { isAdmin, type EveryAppUser } from "@every-app/sdk/server";
import { db } from "@/db";
import { users } from "@/db/schema";

/** The signed-in member, as the queries see them. */
export interface Viewer {
  id: string;
  email: string;
  admin: boolean;
}

export function viewerOf(user: EveryAppUser): Viewer {
  return { id: user.id, email: user.email, admin: isAdmin(user) };
}

/** Records the member on first sight and keeps their email current. */
export async function rememberMember(viewer: Viewer): Promise<void> {
  await db
    .insert(users)
    .values({ id: viewer.id, email: viewer.email })
    .onConflictDoUpdate({ target: users.id, set: { email: viewer.email } });
}
