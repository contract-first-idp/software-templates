package io.github.cfidp.storefront.registryverification;

import java.util.Map;

import jakarta.enterprise.context.ApplicationScoped;
import org.apache.camel.Exchange;
import org.apache.camel.builder.RouteBuilder;

@ApplicationScoped
public class ExampleOperations extends RouteBuilder {

    @Override
    public void configure() {
        from("direct:createItem")
                .setHeader(Exchange.HTTP_RESPONSE_CODE, constant(201))
                .setHeader(Exchange.CONTENT_TYPE, constant("application/hal+json"))
                .setHeader("Location", constant("/items/example"))
                .setBody(constant(Map.of("id", "example",
                        "_links", Map.of("self", Map.of("href", "/items/example")))));

        from("direct:getMissingItem")
                .setHeader(Exchange.HTTP_RESPONSE_CODE, constant(404))
                .setHeader(Exchange.CONTENT_TYPE, constant("application/problem+json"))
                .setBody(constant(Map.of("title", "Item not found", "status", 404)));

        from("direct:removeItem")
                .setHeader(Exchange.HTTP_RESPONSE_CODE, constant(204))
                .setBody(constant(null));
    }
}
