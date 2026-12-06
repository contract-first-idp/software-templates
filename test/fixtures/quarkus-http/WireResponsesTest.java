package io.github.cfidp.storefront.registryverification;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.quarkus.test.common.http.TestHTTPResource;
import io.quarkus.test.junit.QuarkusTest;
import org.junit.jupiter.api.Test;

@QuarkusTest
class WireResponsesTest {

    @TestHTTPResource
    URI baseUri;

    @Test
    void writesTheContractAtTheHttpBoundary() throws Exception {
        var mapper = new ObjectMapper();
        try (var client = HttpClient.newHttpClient()) {
            var created = send(client, "POST", "/items", "application/hal+json");
            assertEquals(201, created.statusCode());
            assertEquals("application/hal+json", created.headers().firstValue("Content-Type").orElseThrow());
            assertEquals("/items/example", created.headers().firstValue("Location").orElseThrow());
            var item = mapper.readTree(created.body());
            assertTrue(item.isObject());
            assertEquals("/items/example", item.at("/_links/self/href").asText());

            var missing = send(client, "GET", "/items/missing", "application/problem+json");
            assertEquals(404, missing.statusCode());
            assertEquals("application/problem+json", missing.headers().firstValue("Content-Type").orElseThrow());
            var problem = mapper.readTree(missing.body());
            assertTrue(problem.isObject());
            assertEquals(404, problem.path("status").intValue());

            var removed = send(client, "DELETE", "/items/example", "*/*");
            assertEquals(204, removed.statusCode());
            assertEquals("", removed.body());
        }
    }

    private HttpResponse<String> send(HttpClient client, String method, String path, String accept) throws Exception {
        var request = HttpRequest.newBuilder(baseUri.resolve(path))
                .header("Accept", accept)
                .method(method, HttpRequest.BodyPublishers.noBody())
                .build();
        return client.send(request, HttpResponse.BodyHandlers.ofString());
    }
}
