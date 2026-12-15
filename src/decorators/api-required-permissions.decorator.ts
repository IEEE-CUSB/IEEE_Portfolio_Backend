import { ApiExtension } from '@nestjs/swagger';

export const ApiRequiredPermissions = (...permissions: string[]) =>
  ApiExtension('x-required-permissions', permissions);

export const ApiPermissionNote = (note: string) =>
  ApiExtension('x-permission-notes', note);
