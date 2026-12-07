# ${{ values.api_id }} OpenAPI contract

This repository owns the complete OpenAPI contract in `specification.yaml`. The Maven POM publishes
validated, immutable contract versions to the Schema Registry. Follow the API's provider Component in
Developer Hub to find the repository for the running service.

## After Creation

1. If you started with a draft, merge the reviewed `specification.yaml` with the real operations
   in this API repository.
2. Review and merge the generated **Add API ${{ values.api_id }}** pull request in the parent
   System repository. That separate pull request enables the publication pipeline.
3. Allow GitOps to reconcile the API build. The initial PipelineRun
   `${{ values.api_id }}-api-initial-*` starts automatically in `${{ values.buildNamespace }}`
   using the existing source commit. While the run is absent, check GitOps reconciliation of
   the API build. Once it succeeds, verify its `contract-git-version` result in the Schema Registry
   before selecting this API in a Component.

```sh
oc -n ${{ values.buildNamespace }} get pipelineruns -l tekton.dev/pipeline=${{ values.api_id }}-api
oc -n ${{ values.buildNamespace }} get pipelinerun <run-name> \
  -o jsonpath='{.status.results[?(@.name=="contract-git-version")].value}'
```

An API is consumable only after its initial publication succeeds. Components do not fall back to
Git or catalog content when the selected Registry artifact is absent.

## Release

The publication lifecycle is:

```text
commit on main
    -> immutable commit-SHA Registry publication

push vX.Y.Z tag
    -> immutable human Registry release vX.Y.Z
```

To create a stable API version that Components can select, tag the intended commit and push the
tag:

```bash
git tag -a v2.1.3 <commit> -m "Release v2.1.3"
git push origin v2.1.3
```

Release tags use `v<major>[.<minor>[.<patch>]][-<prerelease>]`. Tekton resolves the tagged commit,
publishes or finds its SHA version, and creates the distinct immutable Registry version such as
`v2.1.3`. Changing OpenAPI `info.version` updates contract metadata; it does not create a Registry
release.

## Contract

The golden path preserves the self-contained OpenAPI YAML or JSON you supplied. When both document
inputs are empty, it starts a minimal OpenAPI 3.1 scaffold.
Spectral validates structure, metadata, operation identifiers, and platform governance before
publication.

Internal `#/...` references are supported. Relative references to files outside
`specification.yaml` are not.

### Validate the contract before opening a PR

{%- if values.spectralRules and values.spectralRules.repositoryUrl %}
Use `${{ values.spectralRules.path }}` from `${{ values.spectralRules.repositoryUrl }}` at
`${{ values.spectralRules.revision }}`. Those are the same inputs as the publication pipeline.
{%- else %}
Get the ruleset and revision configured for the System's API publication pipeline.
{%- endif %}
Use the CLI version from the shared Spectral task. For its default version, run this in the API
checkout after downloading the pinned ruleset to `ruleset.yaml`.

```sh
npx --yes @stoplight/spectral-cli@6.15.0 lint --ruleset ./ruleset.yaml specification.yaml
```

Retain the lint exit status. Fix errors on the exact file you intend to commit. Under the default
rules, `adidas-oas3-response-success-hal` requires `application/hal+json` on a creation response
that returns a document. Declare `Location` alongside the response type when a creation returns
the new resource URI. A `204` response has no `content` entry.

```yaml
responses:
  '201':
    description: Item created
    headers:
      Location:
        schema:
          type: string
    content:
      application/hal+json:
        schema:
          type: object
```

After validating, commit `specification.yaml` and open a normal contract PR. A draft scaffold can
pass the publication pipeline before operations have been authored. When selecting an API for a
provider, use the published SHA or release containing the actual operations.

## Registry Coordinates

| Coordinate | Value |
| --- | --- |
| Registry group | `${{ values.registryGroupId }}` |
| Registry artifact | `${{ values.api_id }}` |
| Registry API | `${{ values.schemaRegistryApiUrl }}` |

The Maven POM uses the official Apicurio Registry Maven plugin. The System-owned Pipeline validates
the initial revision and every later main push, then publishes a version named with the exact Git
commit SHA.

## Version Selection

| Selection | Behavior |
| --- | --- |
| `latest` | Follows the latest available Registry publication |
| Human release such as `v2.1.3` | Selects one immutable named release |
| Exact 40-character Git SHA | Selects one immutable commit publication |

Prefer a human release or exact SHA for repeatable Component builds. Use `latest` only when a
floating contract is intentional.

## Local Publication

Supply an explicit version and collision policy:

```bash
mvn io.apicurio:apicurio-registry-maven-plugin:3.2.5:register \
  -Dregistry.version=<registry-version> \
  -Dregistry.ifExists=FIND_OR_CREATE_VERSION
```

The repository contains no custom Registry client or downloaded CLI.
