import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

export async function promptValue(label: string) {
  const readline = createInterface({ input: stdin, output: stdout });
  try { return (await readline.question(label)).trim(); }
  finally { readline.close(); }
}

export async function promptHiddenPassword() {
  if (!stdin.isTTY || typeof stdin.setRawMode !== "function") throw new Error("A terminal is required to enter the password privately.");
  stdout.write("Password (hidden): ");
  stdin.setRawMode(true);
  stdin.resume();
  return await new Promise<string>((resolve, reject) => {
    let value = "";
    const finish = (error?: Error) => {
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write("\n");
      if (error) reject(error); else resolve(value);
    };
    const onData = (chunk: Buffer | string) => {
      for (const character of String(chunk)) {
        if (character === "\u0003") return finish(new Error("Password entry cancelled."));
        if (character === "\r" || character === "\n") return finish();
        if (character === "\u007f" || character === "\b") value = value.slice(0, -1);
        else if (character >= " ") value += character;
      }
    };
    stdin.on("data", onData);
  });
}
