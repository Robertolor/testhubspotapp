/**
 * Make OPS_ADMIN_PASSWORD_HASH for the /ops admin login.
 *
 *   npx tsx scripts/ops-hash-password.ts             type (or paste) your own password
 *   npx tsx scripts/ops-hash-password.ts --generate  pick a strong one for you
 *
 * Typed characters show as *. Prints the hash; put that in Vercel as
 * OPS_ADMIN_PASSWORD_HASH. The password itself is never stored anywhere:
 * with --generate it is printed once, here, for your password manager.
 */
import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline";
import { hashOperatorPassword, verifyOperatorPassword } from "../lib/auth/operator";

const MIN_LENGTH = 16;

/** Read a line, echoing * per character. Paste works; Backspace and Ctrl+C too. */
function ask(prompt: string): Promise<string> {
  process.stdout.write(prompt);
  const stdin = process.stdin;
  if (!stdin.isTTY) {
    const rl = createInterface({ input: stdin });
    return new Promise((resolve) => rl.once("line", (line) => (rl.close(), resolve(line))));
  }

  return new Promise((resolve) => {
    let value = "";
    stdin.setRawMode(true);
    stdin.setEncoding("utf8");
    stdin.resume();
    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (char === "\r" || char === "\n") {
          stdin.off("data", onData);
          stdin.setRawMode(false);
          stdin.pause();
          process.stdout.write("\n");
          resolve(value);
          return;
        }
        if (char === "\u0003") {
          process.stdout.write("\n");
          process.exit(130);
        }
        if (char === "\u007f" || char === "\b") {
          if (value.length > 0) {
            value = value.slice(0, -1);
            process.stdout.write("\b \b");
          }
          continue;
        }
        if (char >= " ") {
          value += char;
          process.stdout.write("*");
        }
      }
    };
    stdin.on("data", onData);
  });
}

async function main() {
  let password: string;
  if (process.argv.includes("--generate")) {
    password = randomBytes(18).toString("base64url");
    console.log("Admin password (save it in your password manager now; it isn't stored anywhere):");
    console.log(`  ${password}\n`);
  } else {
    password = await ask(`Admin password (${MIN_LENGTH}+ characters): `);
    if (password.length < MIN_LENGTH) {
      console.error(`That's ${password.length} characters; use at least ${MIN_LENGTH}.`);
      process.exit(1);
    }
    const again = await ask("Same password again: ");
    if (again !== password) {
      console.error("The two entries don't match. Nothing was made; run it again.");
      process.exit(1);
    }
  }

  const hash = hashOperatorPassword(password);
  if (!verifyOperatorPassword(password, hash)) {
    console.error("Hash check failed.");
    process.exit(1);
  }
  console.log("Put this in Vercel as OPS_ADMIN_PASSWORD_HASH (the whole line):");
  console.log(hash);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
