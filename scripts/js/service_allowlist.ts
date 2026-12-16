import { CHAIN_CONFIG } from '../../frontend/config/chains';
import { MiddlewareChain } from '../../frontend/constants/chains';
import {
  EnvProvision,
  EnvProvisionMap,
} from '../../frontend/constants/envVariables';
import { ServiceTemplate } from '../../frontend/types/Service';
import { templateForHomeChain } from '../../frontend/utils/service';

const sortKeys = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, sortKeys((value as Record<string, unknown>)[key])]),
    );
  }
  return value;
};

/** Deep equality of JSON values, regardless of key order. */
const isEqual = (a: unknown, b: unknown) =>
  JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b));

type Fixed = typeof EnvProvisionMap.FIXED;

/** An env variable as the middleware's service allowlist lists it. */
export type AllowlistEnv =
  | { provision_type: Fixed; value: string; value_by_chain?: never }
  | {
      provision_type: Fixed;
      value_by_chain: Record<string, string>;
      value?: never;
    }
  | { provision_type: Exclude<EnvProvision, Fixed> };

export type AllowlistEntry = {
  hash: string;
  agent_release: ServiceTemplate['agent_release'];
  env_variables: Record<string, AllowlistEnv>;
};

/** The middleware's `operate/data/service_allowlist.json`. */
export type ServiceAllowlist = {
  version: 1;
  services: AllowlistEntry[];
};

/** A FIXED value is listed per chain unless every home chain gets the template's own value. */
const fixedEnv = (template: ServiceTemplate, name: string): AllowlistEnv => {
  const chains = Object.keys(template.configurations) as MiddlewareChain[];
  const byChain = Object.fromEntries(
    chains.map((chain) => [
      chain,
      templateForHomeChain(template, chain).env_variables[name].value,
    ]),
  );
  const values = new Set(Object.values(byChain));
  const [value] = values;
  return values.size === 1 && value === template.env_variables[name].value
    ? { provision_type: EnvProvisionMap.FIXED, value }
    : { provision_type: EnvProvisionMap.FIXED, value_by_chain: byChain };
};

const allowlistEntry = (template: ServiceTemplate): AllowlistEntry => ({
  hash: template.hash,
  agent_release: {
    is_aea: template.agent_release.is_aea,
    repository: {
      owner: template.agent_release.repository.owner,
      name: template.agent_release.repository.name,
      version: template.agent_release.repository.version,
    },
  },
  env_variables: Object.fromEntries(
    Object.entries(template.env_variables).map(([name, { provision_type }]) => [
      name,
      provision_type === EnvProvisionMap.FIXED
        ? fixedEnv(template, name)
        : { provision_type },
    ]),
  ),
});

/** The middleware's service allowlist for `templates`; throws when two templates share a hash with different entries. */
export const buildServiceAllowlist = (
  templates: ServiceTemplate[],
): ServiceAllowlist => {
  const byHash = new Map<string, AllowlistEntry>();
  for (const template of templates) {
    const entry = allowlistEntry(template);
    const listed = byHash.get(entry.hash);
    if (listed && !isEqual(listed, entry)) {
      throw new Error(
        `Templates share hash ${entry.hash} with a different agent release or env variables`,
      );
    }
    byHash.set(entry.hash, entry);
  }
  return {
    version: 1,
    services: [...byHash.values()].sort((a, b) =>
      a.hash < b.hash ? -1 : a.hash > b.hash ? 1 : 0,
    ),
  };
};

/** Sorted keys, 2-space indent and a trailing newline, so equal lists are equal bytes. */
export const serializeServiceAllowlist = (allowlist: ServiceAllowlist) =>
  `${JSON.stringify(sortKeys(allowlist), null, 2)}\n`;

/** One line per difference: version, missing or extra hash, agent release, or env variable. */
export const diffServiceAllowlists = (
  expected: ServiceAllowlist,
  actual: ServiceAllowlist,
): string[] => {
  const differences: string[] = [];
  if (expected.version !== actual.version) {
    differences.push(`version: ${expected.version} != ${actual.version}`);
  }
  const actualByHash = new Map(actual.services.map((e) => [e.hash, e]));
  const expectedHashes = new Set(expected.services.map((e) => e.hash));
  for (const entry of expected.services) {
    const listed = actualByHash.get(entry.hash);
    if (!listed) {
      differences.push(`${entry.hash}: missing from the middleware`);
      continue;
    }
    if (!isEqual(entry.agent_release, listed.agent_release)) {
      differences.push(`${entry.hash}: agent_release differs`);
    }
    const names = new Set([
      ...Object.keys(entry.env_variables),
      ...Object.keys(listed.env_variables),
    ]);
    for (const name of [...names].sort()) {
      if (!isEqual(entry.env_variables[name], listed.env_variables[name])) {
        differences.push(`${entry.hash}: env variable ${name} differs`);
      }
    }
  }
  for (const entry of actual.services) {
    if (!expectedHashes.has(entry.hash)) {
      differences.push(`${entry.hash}: not in Pearl's templates`);
    }
  }
  return differences;
};

/** Pearl's default RPC per middleware chain, for every chain it configures. */
export const appRpcDefaults = (): Record<string, string> =>
  Object.fromEntries(
    Object.values(CHAIN_CONFIG).map(({ middlewareChain, rpc }) => [
      middlewareChain,
      rpc,
    ]),
  );

/** One line per chain Pearl configures whose default RPC differs from the middleware's. */
export const compareRpcDefaults = (
  app: Record<string, string>,
  middleware: Record<string, string>,
): string[] =>
  Object.keys(app)
    .sort()
    .filter((chain) => app[chain] !== middleware[chain])
    .map(
      (chain) =>
        `${chain}: Pearl ${app[chain]} != middleware ${middleware[chain] ?? '(none)'}`,
    );

/** What `print_middleware_service_allowlist.py` prints for the pinned middleware. */
export type MiddlewareAllowlistOutput = {
  allowlist: string;
  parsedAllowlist: ServiceAllowlist;
  default_rpcs: Record<string, string>;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isStringRecord = (value: unknown): value is Record<string, string> =>
  isRecord(value) &&
  Object.values(value).every((item) => typeof item === 'string');

/** Throws, naming what is wrong, unless `raw` is the print script's JSON with an allowlist of the expected shape. */
export const parseMiddlewareAllowlistOutput = (
  raw: string,
): MiddlewareAllowlistOutput => {
  let parsed: { allowlist?: unknown; default_rpcs?: unknown };
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(
      'print_middleware_service_allowlist.py did not print JSON',
      {
        cause: error,
      },
    );
  }
  if (typeof parsed?.allowlist !== 'string') {
    throw new Error('The middleware output has no allowlist file text');
  }
  if (!isStringRecord(parsed.default_rpcs)) {
    throw new Error('The middleware default RPCs are not a name-to-URL object');
  }
  let services: unknown;
  try {
    services = JSON.parse(parsed.allowlist);
  } catch (error) {
    throw new Error('The middleware service allowlist is not JSON', {
      cause: error,
    });
  }
  const list = services as Partial<ServiceAllowlist> | null;
  if (
    typeof list !== 'object' ||
    list === null ||
    typeof list.version !== 'number' ||
    !Array.isArray(list.services) ||
    !list.services.every(
      (entry) =>
        typeof entry?.hash === 'string' &&
        isRecord(entry.agent_release) &&
        isRecord(entry.env_variables),
    )
  ) {
    throw new Error(
      'The middleware service allowlist lacks a version or a services list of {hash, agent_release, env_variables}',
    );
  }
  return {
    allowlist: parsed.allowlist,
    parsedAllowlist: list as ServiceAllowlist,
    default_rpcs: parsed.default_rpcs,
  };
};
