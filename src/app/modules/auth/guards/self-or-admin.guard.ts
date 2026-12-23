import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';

/** Use after JwtAuthGuard. Admins may do everything, other users only reach routes with their own `:id`. */
@Injectable()
export class SelfOrAdminGuard implements CanActivate {
    canActivate(context: ExecutionContext): boolean {
        const { user, params } = context.switchToHttp().getRequest();
        return user.role === 'admin' || Number(params.id) === user.id;
    }
}
