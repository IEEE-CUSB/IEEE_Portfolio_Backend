import { Test, TestingModule } from '@nestjs/testing';
import { RbacController } from './rbac.controller';
import { PermissionGuard } from './permission.guard';
import { RoleAssignmentsService } from './role-assignments.service';

describe('RbacController', () => {
  let controller: RbacController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [RbacController],
      providers: [{ provide: RoleAssignmentsService, useValue: {} }],
    })
      .overrideGuard(PermissionGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<RbacController>(RbacController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
