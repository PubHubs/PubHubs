/**
 * Small pure helper that ensures only one instance of an async operation runs at a time.
 * stateHolder must be an object so the function can mutate .current by reference.
 */
export async function ensureSingleExecution<T>(stateHolder: { current: Promise<T> | null }, fn: () => Promise<T>): Promise<T> {
	if (stateHolder.current) {
		return stateHolder.current;
	}

	const p = (async () => {
		try {
			return await fn();
		} finally {
			stateHolder.current = null;
		}
	})();

	stateHolder.current = p;
	return p;
}
