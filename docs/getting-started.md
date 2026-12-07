# Deliver a contract-first application

[Back to the repository overview](../README.md)

## Start in an admitted Domain

| Scaffolder template name | What to do next |
| --- | --- |
| `system-golden-path` | Merge the activation PR in the Domain repository. The resulting System repository owns its environment and delivery configuration. |
| `openapi-specification-golden-path` | Review the specification in its API repository. Merge the generated wiring PR in the System repository, then confirm the exact published version in Apicurio. |
| `component-golden-path` | Select the published API version and merge the Component wiring PR in the System repository. Implement and test operations in the generated service repository. |

Look up Scaffolder metadata using the exact template name. Each template links to the repositories
and PRs it creates. Match the ready Component Pod's image digest to the build for the reviewed
commit, then use the admitted HTTPS Route for behavioral checks.

## Bootstrap a tenant

Platform maintainers perform this step once when admitting a new Domain.

The platform team first registers one or more Backstage `Resource` entities whose `spec.type` is
`contract-first-idp-target`. Each authoritative target publishes its runtime configuration under
`spec.platform`, including the mutable configuration repository and branch, tenant-admission path,
runtime endpoints, and immutable dependency versions. Templates consume the fetched entity directly.

Before running a golden path, verify that the target GitHub organization already exists, the
CF-IDP GitHub App is installed in it, and the fixed `domain-maintainers`, `domain-contributors`, and
`domain-viewers` teams exist. The templates grant those teams `maintain`, `push`, and `pull`
respectively; they do not create teams. Multiple Domains in one organization intentionally share
those role populations. Use separate GitHub organizations when independent populations are
required.

Then run **Create Tenant Domain** and provide identity, a platform target, an ordered lifecycle,
the first/build environment, and namespace suffixes.

The golden path:

1. creates and registers the portable `<domain>-domain` repository;
2. leaves its `systems/` structure empty and stores no cluster endpoint;
3. opens one append-only pull request to the selected platform repository containing only
   `tenants/<domain>/project.yaml` and `tenants/<domain>/application.yaml`.

Merge that platform pull request. The generic `tenant-admissions` Application creates the
per-Domain admission project and parent Application. That parent combines Domain policy with the
target-owned runtime values and renders the Domain chart once. One System discovery
ApplicationSet is created for every ordered environment.

On GitHub, the Domain repository receives push webhooks for both the Argo CD server and ApplicationSet
controller. Normal Git polling remains the recovery path.

Run **System Golden Path** next. Its activation pull request adds
`systems/<system>/environments/<build>.yaml`. Add later environment files through **Activate System
Environment**; no platform repository change is needed.
The System repository receives the same two GitOps push webhooks because its contents drive leaf
ApplicationSets. With the Gitea-compatible actions, both repositories use the Argo CD application
webhook and ApplicationSet's normal Git polling.

## Publish an API and create its provider

1. In the **OpenAPI Specification Golden Path**, select the System and upload or paste an authored
   contract. Headless submissions can pass the YAML or JSON as `specificationText`. For a draft,
   leave both document inputs blank and merge the authored contract in the API repository.
2. Merge the generated **Add API** pull request in the System repository to enable publication.
   Wait for the API PipelineRun to succeed. Read its `contract-git-version` result and confirm
   that exact version in the Registry.
3. In the **Component Golden Path**, select the System and implementation profile. Select
   **Provides an API** and the published contract and version. Review the generated System pull
   request. Write application code in the new Component repository.

Use the selected [Component template](../templates/component/template.yaml) as the source of
its current headless inputs. For example, an implementation that provides a published API can
submit the following filled-in fields. Use the profile, catalog references and version from your
own project.

```yaml
componentName: stock-service
description: Provides inventory lookups and withdrawals.
systemRef: system:default/inventory
implementationProfile: quarkus-camel-openapi
implementsApi: true
apiRef: api:default/stock
providedApiVersion: v1.0.0
```

The Quarkus example uses the JVM default. Set `quarkusBuildTarget: native` to select the native
build recipe when your platform target supports it.

When a headless request is rejected, check its values against the selected template's required and
conditional fields before retrying. Form titles may differ from input keys.

The target reference reserves a future placement seam, but environment-level multi-cluster
placement is not implemented in `v1.0.0`.
