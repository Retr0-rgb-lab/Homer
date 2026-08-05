#!/usr/bin/env node
import { runMetaCli } from "../dist/meta/cli.js";

const code = await runMetaCli(process.argv.slice(2));
process.exit(code);
