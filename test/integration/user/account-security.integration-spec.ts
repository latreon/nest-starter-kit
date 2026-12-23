import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../../../src/app/app.module';

// Needs an empty test database and NODE_ENV=test, so the tables come from the migrations like in production.
describe('Account security (Integration)', () => {
    let app: INestApplication;
    let dataSource: DataSource;
    const password = 'StartPass123!';
    const people = { first: null, ann: null, bob: null, admin: null };

    const api = () => request(app.getHttpServer());
    const login = (email: string, attempt = password) => api().post('/auth/login').send({ email, password: attempt });
    const as = (person: { token: string }) => ({ Authorization: `Bearer ${person.token}` });

    beforeAll(async () => {
        const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
        app = moduleFixture.createNestApplication();
        app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
        await app.init();
        dataSource = app.get(DataSource);
        await dataSource.runMigrations();

        for (const name of Object.keys(people)) {
            const email = `${name}-${Date.now()}@example.com`;
            const created = await api().post('/users').send({ userName: name, email, password });
            people[name] = { id: created.body.id, email, created: created.body };
        }
        await dataSource.query(`UPDATE "users" SET "role" = 'admin' WHERE "id" = $1`, [people.admin.id]);
        for (const person of Object.values(people)) {
            person.token = (await login(person.email)).body.accessToken;
        }
    }, 60000);

    afterAll(async () => {
        await app.close();
    });

    it('should log in on a database made by the migrations', () => {
        expect(people.ann.token).toEqual(expect.any(String));
    });

    it('should not let a user read, change or delete another user', async () => {
        await api().get(`/users/${people.bob.id}`).set(as(people.ann)).expect(403);
        await api().put(`/users/${people.bob.id}`).set(as(people.ann)).send({ password: 'Hacked12345!' }).expect(403);
        await api().delete(`/users/${people.bob.id}`).set(as(people.ann)).expect(403);
        await api().get('/users').set(as(people.ann)).expect(403);
    });

    it('should let a user manage their own account and an admin manage all', async () => {
        await api().get(`/users/${people.ann.id}`).set(as(people.ann)).expect(200);
        await api().get(`/users/${people.ann.id}`).set(as(people.admin)).expect(200);
        await api().get('/users').set(as(people.admin)).expect(200);
    });

    it('should change the profile of the logged-in user, not of another user', async () => {
        const response = await api().put('/users/profile').set(as(people.bob)).send({ userName: 'new-bob' }).expect(200);
        expect(response.body.id).toBe(people.bob.id);
        const [first] = await dataSource.query('SELECT "userName" FROM "users" WHERE "id" = $1', [people.first.id]);
        expect(first.userName).toBe('first');
    });

    it('should never send secrets, except the API key once to its new owner', async () => {
        expect(people.ann.created.apiKey).toEqual(expect.any(String));
        const own = await api().get('/users/profile').set(as(people.ann)).expect(200);
        const one = await api().get(`/users/${people.ann.id}`).set(as(people.admin)).expect(200);
        const all = await api().get('/users').set(as(people.admin)).expect(200);
        expect(own.body.id).toBe(people.ann.id);
        for (const user of [own.body, one.body, ...all.body.items]) {
            for (const secret of ['password', 'apiKey', 'twoFASecret', 'refreshToken']) {
                expect(user).not.toHaveProperty(secret);
            }
        }
    });

    it('should reject the token of a deleted user', async () => {
        await api().delete(`/users/${people.bob.id}`).set(as(people.bob)).expect(200);
        await api().get('/users/profile').set(as(people.bob)).expect(401);
    });

    it('should block repeated logins', async () => {
        const statuses = [];
        for (let attempt = 0; attempt < 30; attempt++) {
            statuses.push((await login(people.ann.email, 'WrongPass123!')).status);
            await new Promise((resolve) => setTimeout(resolve, 20));
        }
        expect(statuses).toContain(429);
    });
});
