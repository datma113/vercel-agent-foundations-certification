// Paths inside the admin sandbox. A dependency-free module so client code and
// agent instructions can reference them without bundling @vercel/sandbox.

/** Working directory of commands in the sandbox. */
export const SANDBOX_HOME = "/vercel/sandbox";
export const MEMORY_FILE = `${SANDBOX_HOME}/memories.md`;
export const DATA_DIR = `${SANDBOX_HOME}/data`;
export const SCRIPTS_DIR = `${SANDBOX_HOME}/scripts`;
