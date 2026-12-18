// Packages
import { server } from '../mocks/server';
import * as sdk from 'matrix-js-sdk';
import type * as MatrixSdk from 'matrix-js-sdk';
import { HttpResponse, http } from 'msw';
import { createPinia, setActivePinia } from 'pinia';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

// Logic
import { Authentication } from '@hub-client/logic/core/authentication';

// Stores
import { MessageType, useMessageBox } from '@hub-client/stores/messagebox';

const createClient = vi.hoisted(() => vi.fn());
const initCryptoWasm = vi.hoisted(() => vi.fn());

vi.mock('matrix-js-sdk', async (importOriginal) => {
	const original = await importOriginal<typeof MatrixSdk>();
	return { ...original, createClient: (opts: { baseUrl: string }) => createClient(opts) };
});

vi.mock('@matrix-org/matrix-sdk-crypto-wasm', async (importOriginal) => ({
	...(await importOriginal<object>()),
	initAsync: () => initCryptoWasm(),
}));

beforeAll(() => server.listen({ onUnhandledRequest: 'warn' }));
afterAll(() => server.close());
afterEach(() => server.resetHandlers());

describe('Authentication.login', () => {
	beforeEach(() => {
		setActivePinia(createPinia());
		createClient.mockReset();
		createClient.mockImplementation((opts: { baseUrl: string }) => ({ baseUrl: opts.baseUrl }));
		const accessToken = JSON.stringify({ token: 'syt_token', userId: '@abc-123:testing' });
		window.history.replaceState({}, '', `/?${new URLSearchParams({ accessToken })}`);
	});

	test('does not contact the hub server, so the hub opens while offline', async () => {
		const requested = vi.fn();
		server.use(http.all('http://testing/*', () => requested()));

		await expect(new Authentication().login()).resolves.toMatchObject({ baseUrl: 'http://testing' });

		expect(requested).not.toHaveBeenCalled();
		expect(createClient).toHaveBeenCalledOnce();
		expect(createClient.mock.calls[0][0]).toMatchObject({ userId: '@abc-123:testing' });
	});
});

/** What Synapse answers to /keys/query for our own device. */
function serverDeviceKeys(hasKeys: boolean) {
	const queried = vi.fn();
	server.use(
		http.post('http://testing/_matrix/client/v3/keys/query', async ({ request }) => {
			queried(await request.json());
			const device_keys = hasKeys ? { '@abc-123:testing': { JKUGHYUMRE: { device_id: 'JKUGHYUMRE' } } } : { '@abc-123:testing': {} };
			return HttpResponse.json({ device_keys });
		}),
	);
	return queried;
}

function acceptWhoami() {
	server.use(http.get('http://testing/_matrix/client/v3/account/whoami', () => HttpResponse.json({ user_id: '@abc-123:testing', device_id: 'JKUGHYUMRE' })));
}

/**
 * Pretend this context may use IndexedDB (jsdom has none). The sync store is stubbed with an in-memory one on purpose:
 * encryption keeps its own database, so it must not depend on whether the sync cache could start.
 */
function withUsableIndexedDB(existingDatabases: string[] = []) {
	const deleteDatabase = vi.fn();
	const open = () => {
		const request: { result?: { close: () => void }; onsuccess?: () => void } = {};
		setTimeout(() => {
			request.result = { close: () => {} };
			request.onsuccess?.();
		});
		return request;
	};
	const databases = () => Promise.resolve(existingDatabases.map((name) => ({ name, version: 1 })));
	vi.stubGlobal('indexedDB', { open, deleteDatabase, databases });
	const prototype = Authentication.prototype as unknown as { _createSyncStore: () => Promise<unknown> };
	vi.spyOn(prototype, '_createSyncStore').mockResolvedValue(new sdk.MemoryStore());
	return { deleteDatabase };
}

describe('Authentication.initCrypto', () => {
	const initRustCrypto = vi.fn();

	beforeEach(async () => {
		setActivePinia(createPinia());
		createClient.mockReset();
		initRustCrypto.mockReset().mockResolvedValue(undefined);
		// A real client, so initCrypto() can set its device id and start its crypto.
		const { createClient: realCreateClient } = await vi.importActual<typeof MatrixSdk>('matrix-js-sdk');
		createClient.mockImplementation((opts: MatrixSdk.ICreateClientOpts) => Object.assign(realCreateClient(opts), { initRustCrypto }));
		const accessToken = JSON.stringify({ token: 'syt_token', userId: '@abc-123:testing' });
		window.history.replaceState({}, '', `/?${new URLSearchParams({ accessToken })}`);
		acceptWhoami();
		serverDeviceKeys(false);
	});

	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
	});

	test('starts encryption with a per-device store when asked and IndexedDB is usable, even if the sync cache is in memory', async () => {
		withUsableIndexedDB();
		const auth = new Authentication();

		await auth.login();

		await expect(auth.initCrypto()).resolves.toBe(true);
		expect(initRustCrypto).toHaveBeenCalledWith({ cryptoDatabasePrefix: 'pubhubs-crypto-@abc-123:testing-JKUGHYUMRE' });
	});

	test('starts loading the crypto WASM before the device lookup, so the two overlap', async () => {
		withUsableIndexedDB();
		initCryptoWasm.mockReset();
		server.use(http.get('http://testing/_matrix/client/v3/account/whoami', () => HttpResponse.json({ errcode: 'M_UNKNOWN_TOKEN' }, { status: 401 })));
		const auth = new Authentication();
		await auth.login();

		await auth.initCrypto();

		await vi.waitFor(() => expect(initCryptoWasm).toHaveBeenCalled());
	});

	test('leaves encryption off when Synapse cannot tell which device the token belongs to', async () => {
		withUsableIndexedDB();
		server.use(http.get('http://testing/_matrix/client/v3/account/whoami', () => HttpResponse.json({ errcode: 'M_UNKNOWN_TOKEN' }, { status: 401 })));
		const auth = new Authentication();
		await auth.login();

		await expect(auth.initCrypto()).resolves.toBe(false);
		expect(initRustCrypto).not.toHaveBeenCalled();
	});

	test('leaves encryption off when the device lookup hits a network error, so sync can still start', async () => {
		withUsableIndexedDB();
		const whoami = vi.fn(() => HttpResponse.error());
		server.use(http.get('http://testing/_matrix/client/v3/account/whoami', whoami));
		const auth = new Authentication();
		await auth.login();

		await expect(auth.initCrypto()).resolves.toBe(false);
		expect(whoami).toHaveBeenCalledTimes(1);
		expect(initRustCrypto).not.toHaveBeenCalled();
	});

	test('leaves encryption off without asking the hub server when this context cannot use IndexedDB', async () => {
		// jsdom has no IndexedDB, as in a storage-blocked iframe.
		const whoami = vi.fn(() => HttpResponse.json({ user_id: '@abc-123:testing', device_id: 'JKUGHYUMRE' }));
		server.use(http.get('http://testing/_matrix/client/v3/account/whoami', whoami));
		const auth = new Authentication();
		await auth.login();

		await expect(auth.initCrypto()).resolves.toBe(false);
		expect(whoami).not.toHaveBeenCalled();
		expect(initRustCrypto).not.toHaveBeenCalled();
	});

	test("deletes the crypto stores of this user's earlier devices, which can never be used again", async () => {
		const { deleteDatabase } = withUsableIndexedDB([
			'pubhubs-crypto-@abc-123:testing-OLDDEVICE::matrix-sdk-crypto',
			'pubhubs-crypto-@abc-123:testing-OLDDEVICE::matrix-sdk-crypto-meta',
			'pubhubs-crypto-@abc-123:testing-JKUGHYUMRE::matrix-sdk-crypto',
			'pubhubs-crypto-@someone-else:testing-THEIRS::matrix-sdk-crypto',
			'pubhubs-db-@abc-123:testing',
		]);

		const auth = new Authentication();
		await auth.login();
		await auth.initCrypto();

		const deletedCryptoStores = deleteDatabase.mock.calls.map(([name]) => name).filter((name) => name.startsWith('pubhubs-crypto-'));
		expect(deletedCryptoStores.sort()).toEqual([
			'pubhubs-crypto-@abc-123:testing-OLDDEVICE::matrix-sdk-crypto',
			'pubhubs-crypto-@abc-123:testing-OLDDEVICE::matrix-sdk-crypto-meta',
		]);
	});

	test('asks the global client for a new device when this device lost its crypto store but Synapse still has its keys', async () => {
		withUsableIndexedDB([]);
		serverDeviceKeys(true);
		const sendMessage = vi.spyOn(useMessageBox(), 'sendMessage').mockImplementation(() => {});
		const auth = new Authentication();
		await auth.login();

		await expect(auth.initCrypto()).resolves.toBe(false);
		expect(sendMessage).toHaveBeenCalledWith(expect.objectContaining({ type: MessageType.RemoveAccessToken }));
		expect(initRustCrypto).not.toHaveBeenCalled();
	});

	test('does not ask Synapse about the device when its crypto store is still there', async () => {
		withUsableIndexedDB(['pubhubs-crypto-@abc-123:testing-JKUGHYUMRE::matrix-sdk-crypto']);
		const queried = serverDeviceKeys(true);

		const auth = new Authentication();
		await auth.login();
		await auth.initCrypto();

		expect(queried).not.toHaveBeenCalled();
		expect(initRustCrypto).toHaveBeenCalled();
	});

	test('does not throw when encryption fails to start', async () => {
		withUsableIndexedDB();
		initRustCrypto.mockRejectedValue(new Error('wasm failed'));
		const auth = new Authentication();
		await auth.login();

		await expect(auth.initCrypto()).resolves.toBe(false);
	});
});
