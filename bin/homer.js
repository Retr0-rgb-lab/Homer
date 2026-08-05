#!/usr/bin/env node
import { getVersion } from "../dist/version.js";

const args = process.argv.slice(2);
if (args[0] === "version" || args[0] === "--version" || args[0] === "-V") {
  console.log(getVersion());
  process.exit(0);
}
console.error("homer: CLI not fully wired (W3). Try: homer version");
process.exit(args.length ? 2 : 0);
