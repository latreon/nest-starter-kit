import { Injectable, UnauthorizedException } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { ExtractJwt, Strategy } from "passport-jwt";
import { ConfigService } from "@nestjs/config";
import { UserEntity } from "../../user/entities/user.entity";
import { UserService } from "../../user/services/user.service";

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
    constructor(configService: ConfigService, private userService: UserService) {
        super({
            jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
            ignoreExpiration: false,
            secretOrKey: configService.get<string>('JWT_SECRET'),
        });
    }

    // Loads the user on every request, so a role change or a deleted account counts at once.
    async validate(payload: { sub: number }): Promise<UserEntity> {
        try {
            return await this.userService.findById(payload.sub);
        } catch {
            throw new UnauthorizedException();
        }
    }
}