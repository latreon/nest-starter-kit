import { MigrationInterface, QueryRunner } from "typeorm";

export class AddRefreshToken1798050000000 implements MigrationInterface {
    name = 'AddRefreshToken1798050000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "refreshToken" text`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "refreshToken"`);
    }
}
