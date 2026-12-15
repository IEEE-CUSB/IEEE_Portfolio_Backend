import type { OpenAPIObject } from '@nestjs/swagger';

type AccessOperation = {
  description?: string;
  'x-required-permissions'?: string[];
  'x-permission-notes'?: string;
};

const METHODS = [
  'get',
  'put',
  'post',
  'delete',
  'options',
  'head',
  'patch',
  'trace',
] as const;

export function addAccessRequirementsToSwagger(document: OpenAPIObject): void {
  for (const [path, pathItem] of Object.entries(document.paths)) {
    for (const method of METHODS) {
      const operation = getOperation(pathItem, method);
      if (!operation) continue;

      const permissions = operation['x-required-permissions'] ?? [];
      const requiredAccess =
        permissions.length > 0
          ? `**Required role permissions (all):** ${permissions
              .map((permission) => `\`${permission}\``)
              .join(', ')}.`
          : path.startsWith('/admin/')
            ? '**Required role permissions:** No matching permission key is currently defined in the catalog; existing middleware and guards still apply.'
            : '**Required role permissions:** None listed in the current catalog; authentication, middleware, or token checks may still apply.';
      const note = operation['x-permission-notes'];

      operation.description = [
        operation.description,
        requiredAccess,
        note ? `**Access note:** ${note}` : undefined,
      ]
        .filter((description): description is string => Boolean(description))
        .join('\n\n');
    }
  }
}

function getOperation(
  pathItem: OpenAPIObject['paths'][string],
  method: (typeof METHODS)[number],
): AccessOperation | undefined {
  return pathItem[method] as AccessOperation | undefined;
}
