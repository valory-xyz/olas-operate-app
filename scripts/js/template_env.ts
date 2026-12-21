// aea's ENV_VARIABLE_RE, which the middleware's `declared_env_names` applies.
const ENV_PLACEHOLDER = /^\$\{(([A-Z0-9_]+):?)?([a-z]+)?(:(.+))?\}$/;

const stringValues = (node: unknown): string[] => {
  if (typeof node === "string") return [node];
  if (Array.isArray(node)) return node.flatMap(stringValues);
  if (typeof node === "object" && node !== null) {
    return Object.values(node).flatMap(stringValues);
  }
  return [];
};

/** The names of whole-value `${NAME…}` placeholders in the override documents of a parsed `service.yaml`. */
export const declaredEnvNames = (
  serviceYamlDocuments: unknown[],
): Set<string> => {
  // The first document is the service itself; the middleware reads only the overrides after it.
  const [, ...overrides] = serviceYamlDocuments;
  const names = new Set<string>();
  stringValues(overrides).forEach((value) => {
    const name = ENV_PLACEHOLDER.exec(value)?.[2];
    if (name) names.add(name);
  });
  return names;
};

/** The template's env variable names its package does not declare, sorted. */
export const undeclaredEnvNames = (
  templateEnvNames: string[],
  serviceYamlDocuments: unknown[],
): string[] => {
  const declared = declaredEnvNames(serviceYamlDocuments);
  return templateEnvNames.filter((name) => !declared.has(name)).sort();
};
