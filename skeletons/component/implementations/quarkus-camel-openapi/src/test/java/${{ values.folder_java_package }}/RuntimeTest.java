package ${{ values.java_package }};

{%- if values.provided_probe %}
import static org.junit.jupiter.api.Assertions.assertEquals;
{%- endif %}
import static org.junit.jupiter.api.Assertions.assertTrue;
{%- if values.provided_probe %}

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

import io.quarkus.test.common.http.TestHTTPResource;
{%- endif %}

import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import org.apache.camel.CamelContext;
import org.junit.jupiter.api.Test;

@QuarkusTest
class RuntimeTest {

    @Inject
    CamelContext camelContext;

    @Test
    void camelContextStarts() {
        assertTrue(camelContext.isStarted());
    }
    {%- if values.provided_probe %}

    @TestHTTPResource
    URI baseUri;

    @Test
    void httpRequestReachesTheOperation() throws Exception {
        // Replace this starter expectation with the operation's intended status and response.
        URI uri = baseUri.resolve(${{ ("." ~ values.provided_probe.path) | dump }});
        HttpRequest request = HttpRequest.newBuilder(uri).GET().build();
        try (HttpClient client = HttpClient.newHttpClient()) {
            var response = client.send(request, HttpResponse.BodyHandlers.ofString());
            assertEquals(501, response.statusCode(), response::body);
            assertTrue(response.body().contains(${{ values.provided_probe.operation_id | dump }}), response::body);
        }
    }
    {%- endif %}
}
