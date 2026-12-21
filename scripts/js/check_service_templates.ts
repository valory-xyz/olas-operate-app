import { SERVICE_TEMPLATES } from '../../frontend/constants/serviceTemplates';
import { loadAll } from 'js-yaml';

import { fetchWithRetry, urlFailure } from './fetch_with_retry';
import { undeclaredEnvNames } from './template_env';

let hasErrors = false;

function logError(msg: string) {
  console.error(msg);
  hasErrors = true;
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