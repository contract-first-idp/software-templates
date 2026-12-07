package ${{ values.java_package }};

{%- if values.provided_operations %}
import java.util.Map;

{%- endif %}
import jakarta.enterprise.context.ApplicationScoped;
{%- if values.provided_operations %}
import org.apache.camel.Exchange;
{%- endif %}
import org.apache.camel.builder.RouteBuilder;
import org.apache.camel.model.rest.RestBindingMode;

@ApplicationScoped
public class ApiRoute extends RouteBuilder {

    @Override
    public void configure() throws Exception {

        restConfiguration().bindingMode(RestBindingMode.json)
                .bindingPackageScan("${{ values.java_package }}")
                {%- if values.provided_api %}
                .dataFormatProperty("json.out.contentTypeHeader", "false")
                .skipBindingOnErrorCode(false)
                {%- endif %};

        {%- if values.provided_api %}
        rest().openApi().specification("${{ values.provided_api.contract_file }}").missingOperation("fail");
        {%- endif %}

        {%- if values.provided_operations %}

        // Replace each starter body with the business operation and its contract response.
        {%- for operation in values.provided_operations %}
        from(${{ ("direct:" ~ operation.operation_id) | dump }})
                .setHeader(Exchange.HTTP_RESPONSE_CODE, constant(501))
                .setHeader(Exchange.CONTENT_TYPE, constant("application/problem+json"))
                .setBody(constant(Map.of("title", "Operation not implemented",
                        "operationId", ${{ operation.operation_id | dump }})));
        {%- endfor %}
        {%- endif %}
        {%- for consumed_api in values.consumed_apis %}
        {%- for operation in consumed_api.operations %}
        from("direct:${{ consumed_api.alias }}.${{ operation.operation_id }}")
                .routeId("consume-${{ consumed_api.alias }}-${{ operation.operation_id }}")
                .removeHeaders("*")
                .to("rest-openapi:${{ consumed_api.contract_file }}#${{ operation.operation_id }}"
                        + "?host={{openapi.client.${{ consumed_api.alias }}.host}}");
        {%- endfor %}
        {%- endfor %}
    }
}
