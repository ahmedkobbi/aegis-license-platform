import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/**
 * JWT auth guard — protects routes that require a logged-in user.
 * Use @UseGuards(JwtAuthGuard) on any route that needs authentication.
 *
 * Per §10: "RBAC enforced via Guards + CASL on every route — default-deny,
 * not default-allow."
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}
