// Packages
import { describe, expect, test } from 'vitest';

// Logic
import { isHubVersionSupported, parseHubVersion } from '@global-client/logic/utils/hubVersion';

describe('parseHubVersion', () => {
	test.each([
		['v3.6.1', [3, 6, 1]],
		['3.6.1', [3, 6, 1]],
		['v3.6.1-rc1', [3, 6, 1]],
		['v3.6.1-12-gabc1234', [3, 6, 1]],
		['v10.0.2\n', [10, 0, 2]],
	])('reads %j', (version, expected) => {
		expect(parseHubVersion(version)).toEqual(expected);
	});

	test.each([undefined, '', 'n/a', 'n/a runtime', 'v3.6', 'abc1234', 'v3.6.1.2'])('gives undefined for %j', (version) => {
		expect(parseHubVersion(version)).toBeUndefined();
	});
});

describe('isHubVersionSupported', () => {
	test.each(['v3.6.0', 'v3.6.0-rc0', 'v3.6.1', 'v3.7.0', 'v4.0.0', 'v3.6.1-12-gabc1234'])('supports %j', (version) => {
		expect(isHubVersionSupported(version)).toBe(true);
	});

	test.each(['v3.5.5', 'v3.5.5-40-gabc1234', 'v2.9.9'])('does not support %j', (version) => {
		expect(isHubVersionSupported(version)).toBe(false);
	});

	test.each([undefined, 'n/a', 'n/a runtime'])('lets an unreadable version %j through', (version) => {
		expect(isHubVersionSupported(version)).toBe(true);
	});
});
