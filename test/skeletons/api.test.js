const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const YAML = require('yaml');
const {XMLValidator} = require('fast-xml-parser');
const {renderDirectory} = require('../helpers/profileRenderer');
const {repositoryRoot: root} = require('../helpers/paths');

test('API skeleton renders valid XML and catalog YAML', async () => {
  const destination = await fs.mkdtemp(path.join(os.tmpdir(), 'api-skeleton-'));
  try {
    const common = {
      api_id: 'orders',
      apiId: 'orders',
      description: 'Orders API',
      buildNamespace: 'orders-build',
      registryGroupId: 'com.example.orders',
      registryArtifactId: 'orders',
      schemaRegistryApiUrl: 'https://registry.example/apis/registry/v3',
      spectralRules: {
        path: 'checks/ruleset.yaml',
        repositoryUrl: 'https://scm.example/governance/rules.git',
        revision: '0123456789abcdef0123456789abcdef01234567',
      },
      owner: 'group:default/domain-maintainers',
      systemRef: 'system:retail/orders',
      scmProvider: 'github',
      scmHost: 'tenant.example',
      domainOrg: 'retail-team',
      domainRepo: 'retail-domain',
      repositoryName: 'orders-api',
    };
    await renderDirectory({
      source: path.join(root, 'skeletons/api/base'),
      destination: path.join(destination, 'base'),
      values: common,
    });
    await renderDirectory({
      source: path.join(root, 'skeletons/api/catalog'),
      destination: path.join(destination, 'catalog'),
      values: common,
    });
    const pom = await fs.readFile(path.join(destination, 'base/pom.xml'), 'utf8');
    expect(XMLValidator.validate(pom)).toBe(true);
    expect(pom).not.toContain('${{');
    expect(pom).toContain(
      '<authServerUrl>${env.APICURIO_AUTH_SERVER_URL}/protocol/openid-connect/token</authServerUrl>');
    expect(pom).toContain('<clientId>${env.APICURIO_CLIENT_ID}</clientId>');
    expect(pom).toContain('<clientSecret>${env.APICURIO_CLIENT_SECRET}</clientSecret>');
    const readme = await fs.readFile(path.join(destination, 'base/README.md'), 'utf8');
    expect(readme).toContain("Follow the API's provider Component in");
    expect(readme).toContain('`checks/ruleset.yaml` from `https://scm.example/governance/rules.git`');
    expect(readme).toContain('`0123456789abcdef0123456789abcdef01234567`');
    expect(readme).toContain('application/hal+json');
    expect(readme).toContain('oc -n orders-build get pipelineruns -l tekton.dev/pipeline=orders-api');
    const catalog = YAML.parse(await fs.readFile(
      path.join(destination, 'catalog/catalog-info.yaml'), 'utf8'));
    expect(catalog.metadata.title).toBe('orders OpenAPI contract');
    expect(catalog.metadata.annotations).toMatchObject({
      'contract-first-idp.github.io/scm-provider': 'github',
      'contract-first-idp.github.io/build-namespace': 'orders-build',
      'contract-first-idp.github.io/schema-registry-group-id': 'com.example.orders',
      'contract-first-idp.github.io/schema-registry-artifact-id': 'orders',
    });
  } finally {
    await fs.rm(destination, {recursive: true, force: true});
  }
});
