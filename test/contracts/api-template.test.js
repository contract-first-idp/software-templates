const fs = require('node:fs');
const path = require('node:path');
const YAML = require('yaml');
const jsonata = require('jsonata');
const {repositoryRoot: root} = require('../helpers/paths');

const template = YAML.parse(fs.readFileSync(
  path.join(root, 'templates/api/template.yaml'),
  'utf8',
));
const source = fs.readFileSync(path.join(root, 'templates/api/template.yaml'), 'utf8');

test('API template consumes runtime configuration from the target entity', () => {
  expect(source).toContain('steps.fetchTarget.output.entity.spec.platform.schemaRegistry.apiUrl');
  expect(source).toContain('steps.fetchTarget.output.entity.spec.platform.cluster.routerDomain');
});

test('an existing catalog API name is rejected before the initial repository is published', async () => {
  const steps = template.spec.steps;
  const lookup = steps.find(step => step.id === 'findExistingApi');
  const validation = steps.find(step => step.id === 'requireUnusedApiName');
  expect(lookup).toMatchObject({
    action: 'catalog:fetch',
    input: {entityRef: 'api:default/${{ parameters.apiId }}', optional: true},
  });
  expect(validation.if).toBe('${{ steps.findExistingApi.output.entity }}');
  expect(steps.indexOf(validation)).toBeGreaterThan(steps.indexOf(lookup));
  expect(steps.indexOf(validation)).toBeLessThan(steps.findIndex(step => step.id === 'publish'));
  await expect(jsonata(validation.input.expression).evaluate({apiId: 'bookings'})).rejects.toMatchObject({
    message: expect.stringContaining('api:default/bookings'),
  });
});

test('API publication location follows the System and Domain build environment', () => {
  const base = template.spec.steps.find(step => step.id === 'renderApiBase');
  const catalog = template.spec.steps.find(step => step.id === 'renderCatalog');
  const namespace = '${{ steps.fetchSystem.output.entity.metadata.name }}'
    + '${{ steps.fetchDomain.output.entity.spec.environments.definitions[steps.fetchDomain.output.entity.spec.environments.build].namespaceSuffix }}';
  expect(base.input.values.buildNamespace).toBe(namespace);
  expect(catalog.input.values.buildNamespace).toBe(namespace);
  const catalogSkeleton = fs.readFileSync(path.join(root, 'skeletons/api/catalog/catalog-info.yaml'), 'utf8');
  expect(catalogSkeleton).toContain('contract-first-idp.github.io/build-namespace: ${{ values.buildNamespace');
});

test('API template stages the selected document without governing it', () => {
  expect(template.spec.steps.find(step => step.id === 'prepareSpecification')).toMatchObject({
    action: 'roadiehq:utils:jsonata',
    input: {
      data: {
        dataUrl: '${{ parameters.specificationFile }}',
        document: '${{ parameters.specificationText }}',
        apiId: '${{ parameters.apiId }}',
        description: '${{ parameters.description }}',
      },
      expression: expect.any(String),
    },
  });
  expect(template.spec.steps.find(step => step.id === 'writeSpecification')).toMatchObject({
    action: 'roadiehq:utils:fs:write',
    input: {
      path: 'api-repo/specification.yaml',
      content: '${{ steps.prepareSpecification.output.result.content }}',
      preserveFormatting: true,
    },
  });
});

test('API preparation preserves either document input and rejects supplying both', async () => {
  const step = template.spec.steps.find(step => step.id === 'prepareSpecification');
  const expression = jsonata(step.input.expression);
  const document = '# Reviewed contract\nopenapi: 3.1.0\npaths: {}\n';
  const dataUrl = `data:application/yaml;base64,${Buffer.from(document).toString('base64')}`;
  expect(await expression.evaluate({document})).toEqual({content: document});
  expect(await expression.evaluate({dataUrl})).toEqual({content: document});
  await expect(expression.evaluate({document, dataUrl})).rejects.toMatchObject({
    message: expect.stringContaining('one document at a time'),
  });
  const draft = await expression.evaluate({apiId: 'inventory', description: 'Inventory API'});
  expect(JSON.parse(draft.content)).toMatchObject({info: {title: 'inventory'}, paths: {}});
});

test('the build webhook accepts a 63-character label and rejects longer combinations before provisioning', async () => {
  const steps = template.spec.steps;
  const validation = steps.find(step => step.id === 'validateBuildWebhook');
  const buildNamespace = 'neighborhood-mural-supply-requests-dev';
  const limit = 63 - `el--api-${buildNamespace}`.length;
  const proposedName = 'a'.repeat(limit);
  const expression = jsonata(validation.input.expression);

  expect(validation.action).toBe('roadiehq:utils:jsonata');
  expect(steps.indexOf(validation)).toBeLessThan(steps.findIndex(step => step.id === 'publish'));
  expect(steps.find(step => step.id === 'webhook').input.webhookUrl)
    .toMatch(/^https:\/\/\$\{\{ steps\.validateBuildWebhook\.output\.result\.hostLabel \}\}/);
  const result = await expression.evaluate({proposedName, buildNamespace});
  expect(result.hostLabel).toBe(`el-${proposedName}-api-${buildNamespace}`);
  expect(result.hostLabel).toHaveLength(63);
  await expect(expression.evaluate({proposedName: 'mural-supply-requests', buildNamespace})).rejects.toMatchObject({
    message: expect.stringContaining(`at most ${limit} characters`),
  });
  await expect(expression.evaluate({proposedName: 'a', buildNamespace: 'a'.repeat(63)})).rejects.toMatchObject({
    message: expect.stringContaining('Choose a shorter System name'),
  });
});
