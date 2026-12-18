// Packages
import { server } from '../mocks/server';
import { HttpResponse, http } from 'msw';
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';

// Logic
import { Api } from '@hub-client/logic/core/apiCore';

beforeAll(() => server.listen({ onUnhandledRequest: 'warn' }));
afterAll(() => server.close());
afterEach(() => server.resetHandlers());

const createApi = () => {
	const api = new Api('http://testing/api', { thing: 'thing' });
	const onUnauthorized = vi.fn();
	api.setAccessToken('own-token');
	api.setOnUnauthorized(onUnauthorized);
	return { api, onUnauthorized };
};

describe('Api access tokens', () => {
	test('sends a per-call token instead of the shared one', async () => {
		const tokens: (string | null)[] = [];
		server.use(
			http.post('http://testing/api/thing', ({ request }) => {
				tokens.push(request.headers.get('Authorization'));
				return HttpResponse.json({});
			}),
		);
		const { api } = createApi();

		await api.apiPOST(api.apiURLS.thing, {}, { accessToken: 'other-token' });
		await api.apiPOST(api.apiURLS.thing, {});

		expect(tokens).toEqual(['Bearer other-token', 'Bearer own-token']);
	});

	test('re-authenticates when our own token is refused', async () => {
		server.use(http.post('http://testing/api/thing', () => HttpResponse.json({ errcode: 'M_UNKNOWN_TOKEN' }, { status: 401 })));
		const { api, onUnauthorized } = createApi();

		await expect(api.apiPOST(api.apiURLS.thing, {})).rejects.toMatchObject({ status: 401 });

		expect(onUnauthorized).toHaveBeenCalledOnce();
	});

	test("does not re-authenticate when another user's token is refused", async () => {
		server.use(http.post('http://testing/api/thing', () => HttpResponse.json({ errcode: 'M_UNKNOWN_TOKEN' }, { status: 401 })));
		const { api, onUnauthorized } = createApi();

		await expect(api.apiPOST(api.apiURLS.thing, {}, { accessToken: 'other-token' })).rejects.toMatchObject({ status: 401 });

		expect(onUnauthorized).not.toHaveBeenCalled();
	});
});
