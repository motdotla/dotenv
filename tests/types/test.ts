import { config, parse, populate, DotenvPopulateInput } from "dotenv";

const env = config();
const dbUrl: string | null =
  env.error || !env.parsed ? null : env.parsed["BASIC"];

config({
  path: ".env-example",
  encoding: "utf8",
  debug: true,
});

parse("test");
parse("test", { fast: true });

const parsed = parse("NODE_ENV=production\nDB_HOST=a.b.c");
const dbHost: string = parsed["DB_HOST"];

const parsedFromBuffer = parse(Buffer.from("JUSTICE=league\n"));
const justice: string = parsedFromBuffer["JUSTICE"];

config({
  // make sure the type accepts process.env (it didn't in the past)
  processEnv: process.env,
});

config({
  fast: true,
});

// At runtime, boolean options are parsed from strings too
// (see parseBoolean in lib/config-options.js), so the types should
// accept them - e.g. values coming from process.env.
config({
  debug: process.env.DEBUG,
  quiet: "false",
  override: "true",
  fast: "true",
});

parse("test", { fast: "true" });

// populate() should accept DotenvPopulateOptions (debug + override only),
// not the broader DotenvConfigOptions
const target: DotenvPopulateInput = {};
populate(target, { DB_HOST: "localhost" });
populate(target, { DB_HOST: "localhost" }, { debug: true });
populate(target, { DB_HOST: "localhost" }, { override: true });
populate(target, { DB_HOST: "localhost" }, { debug: true, override: false });
populate(target, { DB_HOST: "localhost" }, { debug: "true", override: "false" });

// populate() preserves undefined values from DotenvPopulateInput in its result.
const populated = populate({}, { OPTIONAL: undefined });
const optionalValue: string | undefined = populated["OPTIONAL"];
// @ts-expect-error A populated value is not guaranteed to be a string.
const requiredValue: string = populated["OPTIONAL"];
if (optionalValue !== undefined) {
  optionalValue.trim();
}

// config() reports a missing .env file by returning the ENOENT that fs threw,
// so comparing error.code against it must type-check
if (env.error?.code === "ENOENT") {
}
