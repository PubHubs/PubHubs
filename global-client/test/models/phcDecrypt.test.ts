// Packages
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, test } from 'vitest';

// Logic
import { base64ToBytes, base64fromBase64Url } from '@global-client/logic/utils/mssUtils';

// Models
import PHCServer from '@global-client/models/MSS/PHC';

// 32 bytes whose unpadded base64url form contains '-' and '_', as PHC hands out attribute keys.
const KEY_BYTES = new Uint8Array(32).fill(0xfb);
KEY_BYTES[31] = 0xff;
const KEY_BASE64URL = btoa(String.fromCharCode(...KEY_BYTES))
	.replaceAll('+', '-')
	.replaceAll('/', '_')
	.replaceAll('=', '');

describe('PHCServer.decryptData', () => {
	beforeEach(() => setActivePinia(createPinia()));

	test('decrypts with an unpadded base64url key', async () => {
		expect(KEY_BASE64URL).toMatch(/[-_]/);
		expect(KEY_BASE64URL).not.toMatch(/=/);
		expect([...base64ToBytes(base64fromBase64Url(KEY_BASE64URL))]).toEqual([...KEY_BYTES]);

		const phcServer = new PHCServer();
		const plaintext = 'user secret';
		const ciphertext = await phcServer.encryptData(new TextEncoder().encode(plaintext), KEY_BYTES);

		expect(new TextDecoder().decode(await phcServer.decryptData(ciphertext, KEY_BASE64URL))).toEqual(plaintext);
	});
});
