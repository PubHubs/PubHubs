// Packages
import { type MatrixClient } from 'matrix-js-sdk';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, test, vi } from 'vitest';

// Stores
import { SystemDefaults } from '@hub-client/models/constants';
import { type TMessageEvent } from '@hub-client/models/events/TMessageEvent';

// Services
import { initMatrixService } from '@hub-client/services/matrix.service';

import { usePubhubsStore } from '@hub-client/stores/pubhubs';
import { useRooms } from '@hub-client/stores/rooms';
import { useUser } from '@hub-client/stores/user';

describe('PubHubs Store', () => {
	beforeEach(() => {
		setActivePinia(createPinia());
	});

	describe('_constructMessageContent', () => {
		test('public rooms listing', async () => {
			//Pretend to be the client.
			function mockClient(more) {
				return {
					publicRooms: (optional) => {
						const batch = 'batch';
						if (optional && optional.since && optional.since === batch) {
							return { chunk: ['2'] };
						}
						if (more) {
							return { chunk: ['1'], next_batch: batch };
						} else {
							return { chunk: ['1'] };
						}
					},
				};
			}

			const pubhubs = usePubhubsStore() as Partial<any>;
			initMatrixService(mockClient(true) as unknown as MatrixClient);
			let x = await pubhubs.getAllPublicRooms();
			expect(x).toEqual(['1', '2']);
			//We cache the public rooms
			initMatrixService(mockClient(false) as unknown as MatrixClient);
			x = await pubhubs.getAllPublicRooms();
			expect(x).toEqual(['1', '2']);
		});

		test('public rooms pagination stops when the server repeats next_batch', async () => {
			let calls = 0;
			const pubhubs = usePubhubsStore() as Partial<any>;
			initMatrixService({
				publicRooms: () => {
					calls++;
					return Promise.resolve({ chunk: [String(calls)], next_batch: 'same' });
				},
			} as unknown as MatrixClient);
			expect(await pubhubs.getAllPublicRooms()).toEqual(['1', '2']);
			expect(calls).toBe(2);
		});

		test('public rooms pagination stops on an empty page', async () => {
			let calls = 0;
			const pubhubs = usePubhubsStore() as Partial<any>;
			initMatrixService({
				publicRooms: () => {
					calls++;
					return Promise.resolve({ chunk: calls === 1 ? ['1'] : [], next_batch: `batch${calls}` });
				},
			} as unknown as MatrixClient);
			expect(await pubhubs.getAllPublicRooms()).toEqual(['1']);
			expect(calls).toBe(2);
		});

		test('public rooms pagination stops at the page limit', async () => {
			let calls = 0;
			const pubhubs = usePubhubsStore() as Partial<any>;
			initMatrixService({
				publicRooms: () => {
					calls++;
					return Promise.resolve({ chunk: [String(calls)], next_batch: `batch${calls}` });
				},
			} as unknown as MatrixClient);
			const result = await pubhubs.getAllPublicRooms();
			expect(calls).toBe(SystemDefaults.maxPublicRoomsPages);
			expect(result.length).toBe(SystemDefaults.maxPublicRoomsPages);
		});

		test('concurrent public rooms listing shares one request', async () => {
			let calls = 0;
			let respond: (value: { chunk: string[] }) => void = () => {};
			const pubhubs = usePubhubsStore() as Partial<any>;
			initMatrixService({
				publicRooms: () => {
					calls++;
					return new Promise((resolve) => (respond = resolve));
				},
			} as unknown as MatrixClient);

			// A second caller while the first request is in flight must not get the still-empty cache.
			const first = pubhubs.getAllPublicRooms();
			const second = pubhubs.getAllPublicRooms();
			respond({ chunk: ['1'] });
			expect(await first).toEqual(['1']);
			expect(await second).toEqual(['1']);
			expect(calls).toBe(1);
		});

		test('failed public rooms listing is retried on the next call', async () => {
			const pubhubs = usePubhubsStore() as Partial<any>;
			initMatrixService({
				publicRooms: () => Promise.reject(new Error('network')),
			} as unknown as MatrixClient);
			await expect(pubhubs.getAllPublicRooms()).rejects.toThrow('network');

			initMatrixService({ publicRooms: () => Promise.resolve({ chunk: ['1'] }) } as unknown as MatrixClient);
			expect(await pubhubs.getAllPublicRooms()).toEqual(['1']);
		});

		test('getPublicRoomsSafe falls back to the cached list on failure', async () => {
			const pubhubs = usePubhubsStore() as Partial<any>;
			initMatrixService({ publicRooms: () => Promise.resolve({ chunk: ['1'] }) } as unknown as MatrixClient);
			await pubhubs.getAllPublicRooms();

			initMatrixService({ publicRooms: () => Promise.reject(new Error('network')) } as unknown as MatrixClient);
			expect(await pubhubs.getPublicRoomsSafe(true)).toEqual(['1']);
		});

		test('fetchPublicRooms does not reject and keeps the current list on failure', async () => {
			const rooms = useRooms();
			initMatrixService({ publicRooms: () => Promise.resolve({ chunk: [{ room_id: '!a', name: 'A' }] }) } as unknown as MatrixClient);
			expect(await rooms.fetchPublicRooms()).toBe(true);

			initMatrixService({ publicRooms: () => Promise.reject(new Error('network')) } as unknown as MatrixClient);
			expect(await rooms.fetchPublicRooms(true)).toBe(false);
			expect(rooms.publicRooms).toEqual([{ room_id: '!a', name: 'A' }]);
		});

		test('joinRoom succeeds when public rooms cannot be fetched', async () => {
			const pubhubs = usePubhubsStore() as Partial<any>;
			const rooms = useRooms();
			const matrixRoom = { roomId: '!a', name: 'A' };
			initMatrixService({
				publicRooms: () => Promise.reject(new Error('network')),
				joinRoom: () => Promise.resolve(matrixRoom),
				store: { storeRoom: vi.fn() },
			} as unknown as MatrixClient);
			const initRoom = vi.spyOn(rooms, 'initRoomsWithMatrixRoom').mockImplementation(() => {});
			vi.spyOn(rooms, 'updateRoomList').mockImplementation(() => {});

			expect(await pubhubs.joinRoom('!a', 'some.type')).toBe(0);
			expect(initRoom).toHaveBeenCalledWith(matrixRoom, 'A', 'some.type', []);
		});

		test('plain text', async () => {
			const pubhubs = usePubhubsStore();
			const content = await pubhubs._constructMessageContent('Lorem ipsum dolor sit amet,');

			expect(content).toHaveProperty('body', 'Lorem ipsum dolor sit amet,');
			expect(content).toHaveProperty('msgtype', 'm.text');
		});

		// The message input is a plain text field: markup typed by the user is not interpreted, it is
		// kept verbatim in the body. Escaping happens at render time, so nothing is sent as HTML here.
		test('markup is kept verbatim, not sent as html', async () => {
			const pubhubs = usePubhubsStore();
			const content = await pubhubs._constructMessageContent('<b>Lorem</b> ipsum dolor sit amet');

			expect(content).toHaveProperty('body', '<b>Lorem</b> ipsum dolor sit amet');
			expect(content).toHaveProperty('msgtype', 'm.text');
			expect(content).not.toHaveProperty('format');
			expect(content).not.toHaveProperty('formatted_body');
		});

		test('script tags are not sent as html', async () => {
			const pubhubs = usePubhubsStore();
			const source = 'Lorem ipsum dolor <script src="mxc://test.nl">windows.location="bad"</script> amet';
			const content = await pubhubs._constructMessageContent(source);

			expect(content).toHaveProperty('body', source);
			expect(content).toHaveProperty('msgtype', 'm.text');
			expect(content).not.toHaveProperty('format');
			expect(content).not.toHaveProperty('formatted_body');
		});

		// Regression: `<H|` starts a tag as far as an HTML parser is concerned (`|` is a legal tag name
		// character), and the tag is only closed by the next `>` — five lines down, in `>= obs1`.
		// Treating this paste as HTML deleted everything in between.
		test('pasted code containing < is not truncated', async () => {
			const pubhubs = usePubhubsStore();
			const source = [
				'obs1 = Predicate("100<H| + -50<T|")',
				'obs2 = Predicate("100<H| + 50<T|")',
				'# parsing error in:',
				'#obs3 = Predicate("100<H| - 50<T|")',
				'# same outcomes:',
				'print( flip(Fraction(3,10)) >= obs1 )',
				'print( flip(Fraction(3,10)) >= obs2 )',
			].join('\n');
			const content = await pubhubs._constructMessageContent(source);

			expect(content).toHaveProperty('body', source);
			expect(content).toHaveProperty('msgtype', 'm.text');
			expect(content).not.toHaveProperty('format');
			expect(content).not.toHaveProperty('formatted_body');
		});

		test('generics and comparisons are not truncated', async () => {
			const pubhubs = usePubhubsStore();
			const source = 'let x: Vec<T> = a<b && b>c;';
			const content = await pubhubs._constructMessageContent(source);

			expect(content).toHaveProperty('body', source);
			expect(content).not.toHaveProperty('formatted_body');
		});

		const replyTo = (sender: string, mentioned: string[]) =>
			({
				event_id: '$original',
				sender,
				content: { msgtype: 'm.text', body: 'original', 'm.mentions': { user_ids: mentioned } },
			}) as unknown as TMessageEvent;

		test('a reply mentions the original sender and the users they mentioned', async () => {
			useUser().setUserId('@me:hub');
			const content = await usePubhubsStore()._constructMessageContent('reply', undefined, replyTo('@alice:hub', ['@bob:hub', '@alice:hub']));

			expect(content['m.mentions'].user_ids).toEqual(['@bob:hub', '@alice:hub']);
		});

		test('a reply does not mention yourself', async () => {
			useUser().setUserId('@me:hub');
			const content = await usePubhubsStore()._constructMessageContent('reply', undefined, replyTo('@me:hub', ['@bob:hub']));

			expect(content['m.mentions'].user_ids).toEqual(['@bob:hub']);
		});
	});
});
