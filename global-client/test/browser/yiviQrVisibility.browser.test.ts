// Checks, in a real WebKit layout, that the Yivi QR code on the registration and login pages is on
// screen as a whole. A QR code that is cut off - even only at the top - cannot be scanned (#2137,
// #1984). jsdom has no layout, so this cannot be a regular unit test.
// Packages
import { type IStateMachine, type StateChangeEvent, YiviCore, type YiviPluginArgs, type YiviState } from '@privacybydesign/yivi-core';
import { YiviWeb } from '@privacybydesign/yivi-web';
import { type VueWrapper, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { page } from 'vitest/browser';
import { type Ref, defineComponent, h, nextTick } from 'vue';
import { RouterView, createMemoryHistory, createRouter } from 'vue-router';

import '@hub-client/assets/yivi.min.css';

// Logic
import { routes } from '@global-client/logic/core/routes';

import { focus, safeHtml, twClass } from '@hub-client/logic/core/directives';

// Stores
import { useMSS } from '@global-client/stores/mss';

import { useSettings } from '@hub-client/stores/settings';

import { setUpi18n } from '@hub-client/i18n';

// Sizes of the area a page actually gets, so with the browser's own toolbars taken off.
const viewports = [
	{ name: 'iPhone SE, Safari toolbars shown', width: 375, height: 548 },
	{ name: 'iPhone 15', width: 393, height: 659 },
	{ name: 'iPhone 15 Pro Max', width: 430, height: 739 },
	{ name: 'iPad mini, portrait', width: 768, height: 954 },
	{ name: 'desktop', width: 1280, height: 800 },
];

// What the widget shows, standing in for what `YiviClient` decides from the user agent.
type WidgetState = { appButton: boolean; showBackButton: boolean };

// On a phone the widget first offers to open the Yivi app; choosing the QR code instead adds a
// 'back' button under it, which makes the widget taller.
const qrVariants = [
	{ name: 'QR code shown directly', showBackButton: false },
	{ name: 'QR code chosen instead of the app', showBackButton: true },
];

// The few pixels a layout may round off.
const tolerance = 1;

let yiviMountCount = 0;
let yiviInstances: YiviCore[] = [];

/**
 * Render the real Yivi widget into `element` and take it straight to its QR code, or to its 'Open
 * Yivi app' button, the way a session against a Yivi server would - without the server.
 */
const renderYiviWidget = (element: HTMLElement, { appButton, showBackButton }: WidgetState): void => {
	if (!element.id) element.id = `yivi-test-mount-${++yiviMountCount}`;

	const qr = JSON.stringify({ u: 'https://yivi.example/irma/session/abcdefghijklmnopqrst', irmaqr: 'disclosing' });

	// Stands in for `YiviClient`, which talks to the Yivi server and picks QR code or app button.
	class StubYiviClient {
		private stateMachine: IStateMachine;
		constructor({ stateMachine }: YiviPluginArgs) {
			this.stateMachine = stateMachine;
		}
		async start() {
			await this.stateMachine.selectTransition(() => ({ transition: 'initialize', payload: { canRestart: false } }));
			await this.stateMachine.selectTransition(() => ({ transition: 'loaded' }));
		}
		// The widget goes back to checking the user agent on every resize, and so does the session it
		// stands in for - straight back to what it showed.
		stateChange({ newState }: StateChangeEvent) {
			const next: Partial<Record<YiviState, { transition: string; payload?: unknown }>> = {
				CheckingUserAgent: { transition: appButton ? 'prepareButton' : 'prepareQRCode' },
				PreparingYiviButton: { transition: 'showYiviButton', payload: { mobile: 'https://irma.app/-/session#abcdefghijklmnopqrst' } },
				PreparingQRCode: { transition: 'showQRCode', payload: { qr, showBackButton } },
			};
			const step = next[newState];
			if (step) queueMicrotask(() => this.stateMachine.selectTransition(() => step));
		}
	}

	const yivi = new YiviCore({ debugging: false, element: `#${element.id}`, language: 'en' });
	yivi.use(YiviWeb);
	yivi.use(StubYiviClient);
	yivi.start().catch(() => {});
	yiviInstances.push(yivi);
};

const waitForQrCode = async (root: Element): Promise<HTMLElement> => {
	await expect.poll(() => root.querySelector('.yivi-mount .yivi-web-qr-code > svg'), { timeout: 5000 }).toBeTruthy();
	return root.querySelector<HTMLElement>('.yivi-mount .yivi-web-qr-code')!;
};

/**
 * Wait for `element` to stop moving: the carousel scrolls smoothly, and a measurement taken halfway
 * that animation says nothing about where the QR code ends up.
 */
const waitForStableLayout = async (element: HTMLElement): Promise<void> => {
	const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
	const position = () => {
		const { top, left, width, height } = element.getBoundingClientRect();
		return `${top},${left},${width},${height}`;
	};
	let last = position();
	let stableFrames = 0;
	for (let frame = 0; frame < 300 && stableFrames < 10; frame++) {
		await nextFrame();
		const current = position();
		stableFrames = current === last ? stableFrames + 1 : 0;
		last = current;
	}
};

const isClipping = (style: CSSStyleDeclaration): boolean => style.overflowX !== 'visible' || style.overflowY !== 'visible';

/**
 * Expect `element` to be on screen as a whole: inside the viewport, not clipped by any ancestor that
 * clips its overflow, not squeezed, and not covered by anything drawn on top of it.
 */
const expectFullyVisible = (element: HTMLElement): void => {
	const rect = element.getBoundingClientRect();
	const describeRect = (r: DOMRect | { top: number; left: number; bottom: number; right: number }) =>
		`top ${Math.round(r.top)}, left ${Math.round(r.left)}, bottom ${Math.round(r.bottom)}, right ${Math.round(r.right)}`;

	// Not squeezed: the widget draws the QR code at 200x200.
	expect(rect.width, 'QR code width').toBeGreaterThanOrEqual(150);
	expect(Math.abs(rect.width - rect.height), 'QR code is square').toBeLessThanOrEqual(tolerance);

	const clips: { what: string; top: number; left: number; bottom: number; right: number }[] = [
		{ what: 'viewport', top: 0, left: 0, bottom: window.innerHeight, right: window.innerWidth },
	];
	for (let ancestor = element.parentElement; ancestor; ancestor = ancestor.parentElement) {
		if (!isClipping(getComputedStyle(ancestor))) continue;
		const box = ancestor.getBoundingClientRect();
		// The padding box, which is what an ancestor clips its content to.
		const top = box.top + ancestor.clientTop;
		const left = box.left + ancestor.clientLeft;
		clips.push({
			what: `<${ancestor.tagName.toLowerCase()} class="${ancestor.className}">`,
			top,
			left,
			bottom: top + ancestor.clientHeight,
			right: left + ancestor.clientWidth,
		});
	}

	for (const clip of clips) {
		const message = `QR code (${describeRect(rect)}) is cut off by ${clip.what} (${describeRect(clip)})`;
		expect(rect.top, message).toBeGreaterThanOrEqual(clip.top - tolerance);
		expect(rect.left, message).toBeGreaterThanOrEqual(clip.left - tolerance);
		expect(rect.bottom, message).toBeLessThanOrEqual(clip.bottom + tolerance);
		expect(rect.right, message).toBeLessThanOrEqual(clip.right + tolerance);
	}

	// Nothing on top of it: a loading or retry overlay left in place hides the QR code just as well.
	const inset = 2;
	const points = [
		[rect.left + inset, rect.top + inset],
		[rect.right - inset, rect.top + inset],
		[rect.left + inset, rect.bottom - inset],
		[rect.right - inset, rect.bottom - inset],
		[rect.left + rect.width / 2, rect.top + rect.height / 2],
	];
	for (const [x, y] of points) {
		const hit = document.elementFromPoint(x, y);
		expect(element.contains(hit), `the point (${Math.round(x)}, ${Math.round(y)}) of the QR code is covered by ${hit?.outerHTML.slice(0, 120)}`).toBe(true);
	}
};

describe('The Yivi widget on the registration and login pages', () => {
	let wrapper: VueWrapper | undefined;
	let widgetState: WidgetState = { appButton: false, showBackButton: false };

	// The page inside the layout `App.vue` puts it in, the part of it that decides how much room the
	// page gets. Keep the classes in step with App.vue (for the routes that have no menu or global bar).
	const AppLayout = defineComponent({
		render: () =>
			h(
				'div',
				{
					class: 'bg-background font-body text-on-surface text-body no-scrollbar flex h-svh w-screen min-w-lg overflow-x-auto overflow-y-hidden overscroll-none scroll-smooth',
				},
				[h(RouterView, { class: 'flex h-full shrink-0 overflow-y-auto w-[calc(100vw-80px)]! flex-1' })],
			),
	});

	const mountPage = async (path: string) => {
		const router = createRouter({ history: createMemoryHistory(), routes });
		await router.push(path);
		await router.isReady();
		wrapper = mount(AppLayout, {
			attachTo: document.body,
			global: {
				plugins: [router, setUpi18n()],
				directives: { focus, 'safe-html': safeHtml, 'tw-class': twClass },
			},
		});
		await flushPromises();
		return wrapper;
	};

	beforeEach(() => {
		setActivePinia(createPinia());
		const mss = useMSS();

		vi.spyOn(mss, 'initializeServers').mockResolvedValue(undefined);
		vi.spyOn(mss, 'cancelEnter').mockImplementation(() => {});
		// A session that stays on what it shows.
		vi.spyOn(mss, 'enterPubHubs').mockImplementation(async (_method, _mode, mountPoint) => {
			await nextTick();
			renderYiviWidget((mountPoint as Ref<HTMLElement | null>).value!, widgetState);
			return new Promise(() => {});
		});
	});

	afterEach(() => {
		wrapper?.unmount();
		wrapper = undefined;
		yiviInstances.forEach((yivi) => yivi.abort());
		yiviInstances = [];
		vi.restoreAllMocks();
		document.body.replaceChildren();
	});

	const useViewport = async (viewport: (typeof viewports)[number]) => {
		await page.viewport(viewport.width, viewport.height);
		useSettings().updateIsMobile();
	};

	for (const viewport of viewports) {
		for (const variant of qrVariants) {
			describe(`the QR code is visible as a whole: ${viewport.name} (${viewport.width}x${viewport.height}), ${variant.name}`, () => {
				beforeEach(async () => {
					widgetState = { appButton: false, showBackButton: variant.showBackButton };
					await useViewport(viewport);
				});

				test('on the registration page', async () => {
					const view = await mountPage('/register');

					// The QR code is on the third card of the carousel.
					const dots = view.findAll('.rounded-full.cursor-pointer');
					await dots[dots.length - 1].trigger('click');

					const qrCode = await waitForQrCode(document.body);
					await waitForStableLayout(qrCode);
					// Bring it in, the way a user would by swiping or scrolling. What lies outside the
					// scrollable area - content overflowing a centred box at the top - cannot be reached this way.
					qrCode.scrollIntoView({ block: 'nearest', inline: 'center' });
					await waitForStableLayout(qrCode);

					expectFullyVisible(qrCode);
				});

				test('on the login page', async () => {
					const view = await mountPage('/login');

					const loginButton = view.find('.relative > button');
					await loginButton.trigger('click');

					const qrCode = await waitForQrCode(document.body);
					await waitForStableLayout(qrCode);
					qrCode.scrollIntoView({ block: 'nearest', inline: 'nearest' });
					await waitForStableLayout(qrCode);

					expectFullyVisible(qrCode);
				});
			});
		}
	}

	// The loading state of a page covers the spot until the widget has drawn itself. Left up behind a
	// widget that is shorter than it - the 'Open Yivi app' button a phone gets first is - it showed as
	// a second popup behind the first.
	for (const viewport of viewports) {
		describe(`the widget is a single card: ${viewport.name} (${viewport.width}x${viewport.height}), 'Open Yivi app' button`, () => {
			beforeEach(async () => {
				widgetState = { appButton: true, showBackButton: false };
				await useViewport(viewport);
			});

			const waitForAppButton = async (): Promise<HTMLElement> => {
				await expect.poll(() => document.querySelector('.yivi-mount .yivi-web-button-link'), { timeout: 5000 }).toBeTruthy();
				const form = document.querySelector<HTMLElement>('.yivi-mount')!;
				await waitForStableLayout(form);
				return form;
			};

			// Every element drawn as a Yivi card, the widget itself included.
			const visibleCards = () => [...document.querySelectorAll<HTMLElement>('.yivi-web-form')].filter((card) => card.getClientRects().length > 0);

			test('on the registration page', async () => {
				const view = await mountPage('/register');
				const dots = view.findAll('.rounded-full.cursor-pointer');
				await dots[dots.length - 1].trigger('click');

				const widget = await waitForAppButton();

				expect(visibleCards()).toEqual([widget]);
			});

			test('on the login page', async () => {
				const view = await mountPage('/login');
				await view.find('.relative > button').trigger('click');

				const widget = await waitForAppButton();

				expect(visibleCards()).toEqual([widget]);
				// And the popup's tail hangs from the widget, not from an empty stretch of box below it.
				const tail = document.querySelector<HTMLElement>('.relative > .border-t-white')!;
				expect(Math.abs(widget.getBoundingClientRect().bottom - tail.getBoundingClientRect().top)).toBeLessThanOrEqual(tolerance);
			});
		});
	}
});
