import { SERVICE_TEMPLATES } from '../../frontend/constants/serviceTemplates';
import { loadAll } from 'js-yaml';

import { undeclaredEnvNames } from './template_env';

let hasErrors = false;

function logError(msg: string) {
  console.error(msg);
  hasErrors = true;
}

const FETCH_TIMEOUT_MS = 15_000;
const FETCH_RETRIES = 3;
const FETCH_RETRY_DELAY_MS = 2_000;

/** `read` of the first OK response, retried with it, or why the last try failed (an HTTP status or the error), so a 404 reads differently from a timeout. */
async function fetchWithRetry<T>(
  url: string,
  read: (response: Response) => Promise<T>,
  init: RequestInit = {},
): Promise<{ value: T } | { failure: string }> {
  let failure = 'not tried';
  for (let attempt = 1; attempt <= FETCH_RETRIES; attempt++) {
    try {
      const response = await fetch(url, { ...init, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
      if (response.ok) return { value: await read(response) };
      failure = `HTTP ${response.status}`;
    } catch (error) {
      failure = String(error);
    }
    if (attempt < FETCH_RETRIES) {
      await new Promise((resolve) => setTimeout(resolve, FETCH_RETRY_DELAY_MS * attempt));
    }
  }
  return { failure };
}

/** Why `url` cannot be reached, or `null` when it can. */
async function urlFailure(url: string): Promise<string | null> {
  const result = await fetchWithRetry(url, async () => true, { method: 'HEAD' });
  return 'failure' in result ? result.failure : null;
}

async function checkServiceTemplates(): Promise<void> {
  for (const template of SERVICE_TEMPLATES) {
    console.log(''); // Empty line for separation

    const { agent_release, hash, service_version, name } = template;
    let { owner, name: repoName, version } = agent_release.repository;

    console.log(`Checking template: ${name}`);

    // Check 1: service_version should equal agent_release.version
    if (service_version !== version) {
      logError(`❌ Version mismatch for ${name}: service_version ${service_version} != agent_release.version ${version}`);
    } else {
      console.log(`✅ Version match: ${service_version}`);
    }

    // Check 2: GitHub release files
    const releaseUrls = [
      `https://github.com/${owner}/${repoName}/releases/download/${version}/agent_runner_macos_arm64`,
      `https://github.com/${owner}/${repoName}/releases/download/${version}/agent_runner_macos_x64`,
      `https://github.com/${owner}/${repoName}/releases/download/${version}/agent_runner_linux_arm64`,
      `https://github.com/${owner}/${repoName}/releases/download/${version}/agent_runner_linux_x64`,
      `https://github.com/${owner}/${repoName}/releases/download/${version}/agent_runner_windows_x64.exe`,
    ];

    for (const url of releaseUrls) {
      const failure = await urlFailure(url);
      if (failure !== null) {
        logError(`❌ Release file not accessible (${failure}): ${url}`);
      } else {
        console.log(`✅ Release file accessible: ${url.split('/').pop()}`);
      }
    }

    // Check 3: packages.json and service.yaml
    const packagesUrl = `https://raw.githubusercontent.com/${owner}/${repoName}/refs/tags/${version}/packages/packages.json`;
    const packagesUrlOlasSdk = `https://raw.githubusercontent.com/${owner}/${repoName}/refs/tags/${version}/olas-sdk-starter/packages/packages.json`;
    try {
      let packagesResponse = await fetch(packagesUrl);
      if (!packagesResponse.ok) {
        packagesResponse = await fetch(packagesUrlOlasSdk);
        if (!packagesResponse.ok) {
          logError(`❌ Cannot fetch packages.json: ${packagesUrl}`);
          logError(`❌ Cannot fetch packages.json: ${packagesUrlOlasSdk}`);
          continue;
        }
      }
      const packages = await packagesResponse.json();
      const devPackages = packages.dev;

      let strippedKey: string | null = null;
      for (const [key, value] of Object.entries(devPackages)) {
        if (value === hash) {
          strippedKey = key.replace(/^service\//, '').split('/')[1];
          break;
        }
      }

      if (!strippedKey) {
        logError(`❌ Hash ${hash} not found in packages.json dev`);
        continue;
      }

      const serviceYamlUrl = `https://gateway.autonolas.tech/ipfs/${hash}/${strippedKey}/service.yaml`;
      const serviceYamlFetch = await fetchWithRetry(serviceYamlUrl, (response) => response.text());
      if ('failure' in serviceYamlFetch) {
        logError(`❌ Service YAML not accessible (${serviceYamlFetch.failure}): ${serviceYamlUrl}`);
        continue;
      }
      const serviceYaml = serviceYamlFetch.value;
      console.log(`✅ Service YAML accessible: ${strippedKey}/service.yaml`);

      // Check 4: the middleware refuses a template variable its package does not declare
      let serviceYamlDocuments: unknown[];
      try {
        serviceYamlDocuments = loadAll(serviceYaml);
      } catch (error) {
        logError(`❌ Cannot parse ${strippedKey}/service.yaml of ${name}: ${error}`);
        continue;
      }
      const undeclared = undeclaredEnvNames(
        Object.keys(template.env_variables),
        serviceYamlDocuments,
      );
      if (undeclared.length > 0) {
        logError(
          `❌ Env variables not declared by ${strippedKey}/service.yaml: ${undeclared.join(', ')}`,
        );
      } else {
        console.log('✅ Every env variable is declared by the package');
      }
    } catch (error) {
      logError(`❌ Error fetching packages.json: ${error}`);
    }
  }
}

checkServiceTemplates().then(() => {
  if (hasErrors) process.exit(1);
}).catch((error) => {
  console.error(error);
  process.exit(1);
});