import { Sandbox } from "@vercel/sandbox";
import { DATA_DIR, MEMORY_FILE, SCRIPTS_DIR } from "./sandbox-paths";

/**
 * The admin agent's single, persistent Vercel Sandbox.
 *
 * Named sandboxes are persistent: the filesystem is snapshotted when the VM
 * stops and restored on the next use. That is what lets fetched data,
 * reusable scripts and `memories.md` survive across conversations, while
 * every command still runs in an isolated microVM, never on the app server.
 */
export const ADMIN_SANDBOX_NAME = "ship-it-shop-admin";

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

export function getAdminSandbox(): Promise<Sandbox> {
  return Sandbox.getOrCreate({
    name: ADMIN_SANDBOX_NAME,
    timeout: 30 * MINUTE_MS,
    snapshotExpiration: 7 * DAY_MS,
    // Commands only process data our tools put in the sandbox. Without
    // network access, a generated command can't send that data anywhere.
    networkPolicy: "deny-all",
    onCreate: async (sandbox) => {
      await sandbox.runCommand("mkdir", ["-p", DATA_DIR, SCRIPTS_DIR]);
    },
  });
}

/** Reads the agent's memory file, or null when nothing has been saved yet. */
export async function readMemoryFile(): Promise<string | null> {
  const sandbox = await getAdminSandbox();
  const buffer = await sandbox.readFileToBuffer({ path: MEMORY_FILE });
  const text = buffer ? new TextDecoder().decode(buffer).trim() : "";
  return text.length > 0 ? text : null;
}
