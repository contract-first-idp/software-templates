const fs = require('node:fs/promises');
const assert = require('node:assert/strict');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {profileValues, providedApi} = require('../helpers/componentProfileFixtures');
const {renderComponentProfile} = require('../helpers/profileRenderer');
const {repositoryRoot: root} = require('../helpers/paths');
const YAML = require('yaml');
const jsonata = require('jsonata');

const profiles = [
  'spring-boot-openapi',
  'spring-boot-camel-openapi',
  'quarkus-camel-openapi',
  'quarkus-camel-openapi-yaml',
  'nodejs-openapi',
];

function run(directory, command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: directory,
      stdio: 'inherit',
    });
    child.on('error', reject);
    child.on('close', code => code === 0
      ? resolve()
      : reject(new Error(`${command} ${args.join(' ')} exited ${code} in ${directory}`)));
  });
}

async function verify(directory, profile) {
  if (profile === 'nodejs-openapi') {
    await run(directory, 'npm', ['ci', '--ignore-scripts']);
    await run(directory, 'npm', ['test']);
    await run(directory, 'npm', ['run', 'build']);
    return;
  }
  await run(directory, './mvnw', ['-ntp', '-q', 'verify']);
}

async function verifyQuarkusHttpResponses(directory) {
  const profile = 'quarkus-camel-openapi';
  const fixture = path.join(root, 'test/fixtures/quarkus-http');
  const contract = await fs.readFile(path.join(fixture, 'specification.yaml'));
  const api = {...providedApi, version: 'v1.0.0'};
  const contentPath = `/apis/registry/v3/groups/${api.registry_group_id}/artifacts/${api.registry_artifact_id}/versions/${api.version}/content`;
  const registry = http.createServer((request, response) => {
    if (request.method !== 'GET' || request.url !== contentPath) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {'content-type': 'application/yaml'}).end(contract);
  });
  try {
    await new Promise(resolve => registry.listen(0, '127.0.0.1', resolve));
    const values = profileValues({
      implementationProfile: profile,
      provided_api: api,
      schema_registry_api_url: `http://127.0.0.1:${registry.address().port}/apis/registry/v3`,
    });
    const component = YAML.parse(await fs.readFile(path.join(root, 'templates/component/template.yaml'), 'utf8'));
    const discovery = component.spec.steps.find(step => step.id === 'discoverProvidedOperations');
    const {operations, probe} = await jsonata(discovery.input.expression).evaluate(YAML.parse(contract.toString()));
    await renderComponentProfile({root, profile, destination: directory, values: {
      ...values, provided_operations: operations, provided_probe: probe,
    }});
    await verify(directory, profile);
    assert.deepEqual(await fs.readFile(path.join(directory, 'target/generated-resources/openapi', api.contract_file)), contract);
    console.log(`Generated HTTP requests reach the scaffold’s explicit missing implementation: ${profile}`);

    await renderComponentProfile({root, profile, destination: directory, values});
    await fs.copyFile(path.join(fixture, 'ExampleOperations.java'),
      path.join(directory, 'src/main/java', values.folder_java_package, 'ExampleOperations.java'));
    await fs.copyFile(path.join(fixture, 'WireResponsesTest.java'),
      path.join(directory, 'src/test/java', values.folder_java_package, 'WireResponsesTest.java'));
    await verify(directory, profile);
    assert.deepEqual(await fs.readFile(path.join(directory, 'target/generated-resources/openapi', api.contract_file)), contract);
    console.log(`Contract and HTTP response checks passed: ${profile}`);
  } finally {
    await new Promise(resolve => registry.close(resolve));
  }
}

async function main() {
  const temporaryRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'component-build-'));
  try {
    for (const profile of process.argv.includes('--quarkus-http-only') ? [] : profiles) {
      const directory = path.join(temporaryRoot, profile);
      await renderComponentProfile({
        root,
        profile,
        destination: directory,
        values: profileValues({
          implementationProfile: profile,
          provided_api: null,
          consumed_apis: [],
        }),
      });
      await verify(directory, profile);
      console.log(`Build baseline passed: ${profile}`);
    }
    await verifyQuarkusHttpResponses(path.join(temporaryRoot, 'quarkus-http-responses'));
  } finally {
    await fs.rm(temporaryRoot, {recursive: true, force: true});
  }
}

main().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
