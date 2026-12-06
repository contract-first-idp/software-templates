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
