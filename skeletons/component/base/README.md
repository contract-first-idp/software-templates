# ${{ values.componentName }}

${{ values.description }}

| Attribute | Value |
| --- | --- |
| System | `${{ values.systemRef }}` |
| Implementation profile | `${{ values.implementationProfile }}` |
| Approved build profile | `${{ values.buildProfile }}` |
| Build service | Tekton/OpenShift Pipelines |
| Schema Registry API | `${{ values.schemaRegistryApiUrl }}` |

This repository owns implementation source and developer tooling. Runtime and build desired state
live under this Component in the parent System repository. Tekton clones this public repository
without a Git write credential.

## After Creation

1. Review and merge the Component pull request in the parent System repository.
2. Wait for the Component environment, runtime, and initial build to become healthy.
3. Confirm that the `git-<full-commit-sha>` image exists before creating a human release.

Send source changes to this repository through a pull request. If you have read access, fork the
repository in your account, push the contribution branch there, and open the PR against this
repository. Use the parent System repository for GitOps changes.

Include the local validation results in your pull request. Follow the repository's branch
protection for required reviews and checks. In Gitea, a combined status of `pending` with zero
checks means no check has been recorded for that commit. The Component's Tekton build starts
when the change reaches `main`.

## Find the running service

In the `${{ values.buildEnvironment }}` environment, OpenShift places Deployment and Route
`${{ values.componentName }}` in namespace `${{ values.buildNamespace }}`. The Git repository name
includes the System name, while the Deployment and Route use the Component name.

```sh
oc -n ${{ values.buildNamespace }} get deployment/${{ values.componentName }} route/${{ values.componentName }}
oc -n ${{ values.buildNamespace }} describe route/${{ values.componentName }}
oc -n ${{ values.buildNamespace }} get pods -l app.kubernetes.io/name=${{ values.componentName }} \
  -o custom-columns='POD:.metadata.name,READY:.status.containerStatuses[0].ready,IMAGE_ID:.status.containerStatuses[0].imageID'
```

The development Deployment uses `latest`. Match the ready Pod's image digest to `IMAGE_DIGEST`
from the successful build-and-push TaskRun, and verify `COMMIT` in the clone TaskRun for the
same PipelineRun. Run the behavior checks against the admitted HTTPS Route.

## Release and Promotion

```text
push to main
    -> build git-<full-sha> and update latest

push vX.Y.Z tag
    -> attach the human release tag to the existing image digest

Promote Component in Developer Hub
    -> update the desired release in the next environment
```

Create a release by tagging a commit that has already built successfully:

```bash
git tag -a v1.7.3 <commit> -m "Release v1.7.3"
git push origin v1.7.3
```

Creating the Git tag does not rebuild the Component. Release materialization resolves the
commit's existing `git-<full-sha>` image and adds the human tag to that digest. Wait for the
tag to appear in Quay before selecting it for promotion.

Creating a release does not promote an environment. After materialization succeeds, run
**Promote Component** in Developer Hub. That workflow opens a pull request to update
`components/${{ values.componentName }}/releases/<environment>.yaml` in the parent System
repository. Merging it selects the release for the next environment and starts target-local image
promotion. To roll back, select an older release through the same workflow.

The shared release guard permits an absent human tag or one already resolving to the same digest;
it rejects attempts to move an existing tag to a different artifact.

## Local Development

Use the project tooling so local and pipeline builds share project configuration. The
`.devfile.yaml` provides the matching editor and workspace entrypoint. In a Java workspace with
Maven installed, run `mvn test`. On a workstation with access to Maven Central, `./mvnw test`
bootstraps the pinned Maven version. The Node.js profile uses `npm ci && npm test`.

{%- if values.implementationProfile == 'quarkus-camel-openapi' and values.provided_api %}

### Implement and test a Camel operation

Run `mvn initialize` to inspect the selected Registry contract under
`target/generated-resources/openapi`. Keep the generated `rest().openApi()` route. Camel uses the
contract for the HTTP method and path and looks up the handler at `direct:<operationId>`.

[`ApiRoute.java`](src/main/java/${{ values.folder_java_package }}/ApiRoute.java) contains the starter handlers. Each returns HTTP 501 with its operation ID until
you replace the body with business logic. Camel fails startup when a contract operation has no
matching handler. Start by editing the corresponding `from("direct:<operationId>")` route and
replace the starter test expectation with an assertion for the intended behavior.

`ApiRoute` keeps JSON binding on for success and error bodies and preserves the response media
type set by the operation. Declare request and response records in the implementation package
or use maps. Maven retrieves the contract for Camel to route requests. A string
containing JSON is encoded as a JSON string under this binding mode. For a creation operation
whose contract declares `201`, HAL, and a `Location` header, the route could contain the following
(using `org.apache.camel.Exchange` and `java.util.Map`). Use your own operation ID and values.

```java
from("direct:createItem")
        .setHeader(Exchange.HTTP_RESPONSE_CODE, constant(201))
        .setHeader(Exchange.CONTENT_TYPE, constant("application/hal+json"))
        .setHeader("Location", constant("/items/example"))
        .setBody(constant(Map.of("id", "example",
                "_links", Map.of("self", Map.of("href", "/items/example")))));
```

For a declared `application/problem+json` error, set the contract's status and media type and
return a structured Java body with the declared fields. For `204`, set the status and use
`.setBody(constant(null))` so the wire body is empty.

Use [`RuntimeTest.java`](src/test/java/${{ values.folder_java_package }}/RuntimeTest.java) to
exercise the actual HTTP interface through `@TestHTTPResource` and the JDK
`HttpClient`. The scaffold includes an HTTP-to-operation test for a GET on a root-mounted contract
when available. For other contracts, add a test with the HTTP method, deployed base path, and
a representative request from the contract. Assert the status, media type, and declared headers. Parse JSON into a tree
and assert that it is an object before checking its fields. For a no-content response, assert
that the received body is empty. Run `mvn test` with JDK 21.

Maven can show and retrieve the exact Camel versions used by this project.

```sh
mvn dependency:tree -Dincludes=org.apache.camel:camel-rest-openapi,org.apache.camel:camel-support
mvn dependency:sources -DincludeGroupIds=org.apache.camel -DincludeArtifactIds=camel-rest-openapi,camel-support
mvn dependency:resolve -Dclassifier=javadoc -DincludeGroupIds=org.apache.camel -DincludeArtifactIds=camel-rest-openapi,camel-support
```

Open the matching `-sources.jar` in your IDE or inspect it with `jar` and `unzip` in the local
Maven repository. Javadocs are available when the dependency repository publishes that classifier.
`RestBindingAdvice` in `camel-support` explains when the body is marshalled and how Camel handles
response headers.

{%- endif %}
{%- if values.implementationProfile == 'nodejs-openapi' %}
The Node.js service uses Express and `openapi-backend` for HTTP routing and contract validation,
`openapi-client-axios` for generated typed consumers, `openapicmd` for TypeScript type generation,
and the built-in `node:test` runner. `npm test` generates contracts and types, compiles the project,
and runs the compiled tests.
{%- endif %}

## Runtime Configuration

Runtime configuration is owned in the parent System repository:

| Path | Purpose |
| --- | --- |
| `components/${{ values.componentName }}/values.yaml` | Build and shared Component intent |
| `components/${{ values.componentName }}/environments/<environment>.yaml` | Replicas, Route, health checks, resources, environment variables, and Secrets |
| `components/${{ values.componentName }}/releases/<environment>.yaml` | Selected image tag |

Keep runtime configuration out of release files so promotion and rollback change only the
artifact selection.

## API Dependencies

The generated build configuration records each selected contract and downloads it from the Schema
Registry. The selection behavior is the same across implementation profiles:

| Selection | Build behavior |
| --- | --- |
| `latest` | Follows the latest available Registry publication |
| Human release tag | Downloads the matching immutable Registry version |
| Exact Git SHA | Downloads the matching immutable commit publication |

`latest` can change a generated model without a Component source change. Prefer a release or SHA
for repeatable builds. Missing Registry artifacts fail the build without falling back to Git or
catalog content.

{%- if values.implementationProfile == 'nodejs-openapi' %}
Node.js builds download contracts into `contracts/`. `openapicmd` generates the provided API's
server types and each consumed API's client types under `src/generated/`; generated typed client
factories live in `src/generated/clients.ts`.
{%- else %}
Java builds download contracts during Maven `initialize` and write them under
`target/generated-resources/openapi`.
{%- endif %}

{%- if values.provided_api %}
## Provided API

| Attribute | Value |
| --- | --- |
| Catalog reference | `${{ values.provided_api.ref }}` |
| Registry group | `${{ values.provided_api.registry_group_id }}` |
| Registry artifact | `${{ values.provided_api.registry_artifact_id }}` |
| Selected version | `${{ values.provided_api.version }}` |
{%- if values.implementationProfile == 'nodejs-openapi' %}
| Local contract | `contracts/provided-api.yaml` |
| Generated types | `src/generated/provided-api.d.ts` |
{%- else %}
| Local contract | `target/generated-resources/openapi/${{ values.provided_api.contract_file }}` |
{%- endif %}
{%- endif %}

## Consumed APIs

{%- if values.consumed_apis | length > 0 %}
{%- for api in values.consumed_apis %}
### `${{ api.ref }}`

| Attribute | Value |
| --- | --- |
| Registry group | `${{ api.registry_group_id }}` |
| Registry artifact | `${{ api.registry_artifact_id }}` |
| Selected version | `${{ api.version }}` |
{%- if values.implementationProfile == 'nodejs-openapi' %}
| Local contract | `contracts/${{ api.alias }}.yaml` |
| Generated client types | `src/generated/clients/${{ api.alias }}.d.ts` |
| Runtime URL override | `OPENAPI_CLIENT_${{ api.alias | upper | replace('-', '_') }}_URL` |
| Generated default URL | `http://${{ api.name }}:8080` |
{%- else %}
| Local contract | `target/generated-resources/openapi/${{ api.contract_file }}` |
| Default host property | `openapi.client.${{ api.alias }}.host=http://${{ api.name }}:8080` |
{%- endif %}

{%- if values.implementationProfile != 'nodejs-openapi' %}
{%- if api.operations | length > 0 %}
Generated operation entry points:

{%- for operation in api.operations %}
- `${{ operation.method | upper }} ${{ operation.path }}` routes to
  `direct:${{ api.alias }}.${{ operation.operation_id }}`
{%- endfor %}
{%- else %}
No operation-specific routes were generated. Use the contract's operation IDs when adding routes.
{%- endif %}
{%- endif %}

{%- endfor %}
{%- else %}
This Component does not currently consume an API.
{%- endif %}

Cross-System contract consumption is supported in v1. Runtime endpoint resolution is owned by
environment configuration and may override the generated default shown above. CF-IDP does not
automatically discover runtime endpoints from catalog or contract metadata.
