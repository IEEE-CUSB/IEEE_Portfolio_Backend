import { Controller, Get } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ApiTags, DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { OpenAPIObject } from '@nestjs/swagger';
import { ApiRequiredPermissions } from '../decorators/api-required-permissions.decorator';
import { addAccessRequirementsToSwagger } from './swagger-access';

@ApiTags('admin/test')
@Controller('admin/test')
class PermissionDocumentationController {
  @Get()
  @ApiRequiredPermissions('workshop:read')
  list() {}
}

describe('addAccessRequirementsToSwagger', () => {
  it('documents all required permissions and route-specific access notes', () => {
    const operation: {
      responses: {};
      description?: string;
      'x-required-permissions': string[];
      'x-permission-notes': string;
    } = {
      responses: {},
      'x-required-permissions': ['workshop:update', 'media:upload'],
      'x-permission-notes': 'Image updates require both permissions.',
    };
    const document: OpenAPIObject = {
      openapi: '3.0.0',
      info: { title: 'API', version: '1.0' },
      paths: { '/admin/workshops/{id}/image': { post: operation } },
    };

    addAccessRequirementsToSwagger(document);

    expect(operation.description).toContain(
      '**Required role permissions (all):** `workshop:update`, `media:upload`.',
    );
    expect(operation.description).toContain(
      '**Access note:** Image updates require both permissions.',
    );
  });

  it('clarifies when the catalog has no mapping for an operation', () => {
    const document: OpenAPIObject = {
      openapi: '3.0.0',
      info: { title: 'API', version: '1.0' },
      paths: {
        '/admin/categories/{id}/usage': { get: { responses: {} } },
        '/events': { get: { responses: {} } },
      },
    };

    addAccessRequirementsToSwagger(document);

    expect(
      document.paths['/admin/categories/{id}/usage'].get?.description,
    ).toContain(
      'No matching permission key is currently defined in the catalog',
    );
    expect(document.paths['/events'].get?.description).toContain(
      'None listed in the current catalog',
    );
  });

  it('renders decorator permissions in generated Swagger operations', async () => {
    const module = await Test.createTestingModule({
      controllers: [PermissionDocumentationController],
    }).compile();
    const app = module.createNestApplication();
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().setTitle('Test API').setVersion('1.0').build(),
    );

    addAccessRequirementsToSwagger(document);

    expect(document.paths['/admin/test'].get?.description).toContain(
      '`workshop:read`',
    );
    await app.close();
  });
});
