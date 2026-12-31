import { readProfile, saveProfile } from "@/product/book";
import { ProfileChange } from "@/product/input";
import { api } from "@/server/api";

export const GET = api(({ ws }) => ({ profile: readProfile(ws.data) }));
export const PUT = api(async ({ ws, body }) => {
  const { told, ...before } = readProfile(ws.data);
  const after = await body(ProfileChange);
  saveProfile(ws.data, after);
  ws.record("details.changed", "Your import details", told ? before : undefined, after);
});
