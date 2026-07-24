import { openApiSpec } from '@/lib/openapi-spec';

/**
 * GET /api/v1/openapi
 * Returns the OpenAPI 3.1 specification as JSON.
 *
 * Consumable by:
 *   - Swagger UI (https://editor.swagger.io)
 *   - Postman (Import → OpenAPI)
 *   - Redoc (https://redocly.com/redoc)
 *   - openapi-generator (SDK generation)
 *
 * Not auth-protected — the spec itself contains no secrets.
 */

export async function GET() {
  return Response.json(openApiSpec, {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'public, max-age=3600',
      'access-control-allow-origin': '*',
    },
  });
}
