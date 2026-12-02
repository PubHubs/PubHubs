// Packages
import { type Pinia } from 'pinia';

// Logic
import { hub_api } from '@global-client/logic/core/api';
import { handleErrors, requestOptions } from '@global-client/logic/utils/mssUtils';

import { type HubSettingsJSONParser } from '@hub-client/logic/json-utility';

// Models
import {
	type DeactivateCompleteResp,
	type DeactivateStartResp,
	type EnterCompleteResp,
	type EnterStartResp,
	type HubDeactivateCompleteReq,
	type HubDeactivateCompleteResp,
	type HubDeactivateStartResp,
	type HubEnterCompleteReq,
	type HubEnterCompleteResp,
	type HubEnterStartResp,
} from '@global-client/models/MSS/TGeneral';

// Stores
import { FeatureFlag, type SettingsStore, useSettings } from '@hub-client/stores/settings';

class Hub {
	readonly hubId: string;
	readonly hubName: string;
	readonly url: string;
	readonly serverUrl: string;
	description: string;
	logo: string;
	/** The `hub_version` from the hub's `.ph/info`, so the app can tell a hub that is too old for it (hubVersion.ts). */
	hubVersion?: string;

	private readonly settingsStore: SettingsStore;

	constructor(hubId: string, hubName: string, url: string, serverUrl: string, description?: string, pinia?: Pinia) {
		this.hubId = hubId;
		this.hubName = hubName;
		this.url = url;
		this.serverUrl = serverUrl;
		if (description !== undefined) {
			this.description = description;
		} else {
			this.description = hubId;
		}
		this.logo = '';
		if (pinia) {
			// Needed in testing
			this.settingsStore = useSettings(pinia);
		} else {
			this.settingsStore = useSettings();
		}
	}

	public get name(): string {
		return this.hubName;
	}

	public get iconUrlLight(): string {
		if (this.settingsStore.isFeatureEnabled(FeatureFlag.hubSettings)) {
			return `${this.serverUrl}${hub_api.apiURLS.iconLight}`;
		} else {
			return `${this.url}/img/logo.svg`;
		}
	}

	public get iconUrlDark(): string {
		if (this.settingsStore.isFeatureEnabled(FeatureFlag.hubSettings)) {
			return `${this.serverUrl}${hub_api.apiURLS.iconUrlDark}`;
		} else {
			return `${this.url}/img/logo-dark.svg`;
		}
	}
	public get bannerUrl(): string {
		if (this.settingsStore.isFeatureEnabled(FeatureFlag.hubSettings)) {
			return `${this.serverUrl}${hub_api.apiURLS.bannerUrl}`;
		} else {
			return `${this.url}/img/banner.svg`;
		}
	}
	public async getHubJSON(): Promise<HubSettingsJSONParser | undefined> {
		// TODO change the description value here to the fetched summary
		if (this.settingsStore.isFeatureEnabled(FeatureFlag.hubSettings)) {
			return await hub_api.apiGET(`${this.serverUrl}${hub_api.apiURLS.hubSettingsUrl}`);
		} else {
			return undefined;
		}
	}

	public async enterStartEP() {
		const enterStartRespFn = () => hub_api.api<HubEnterStartResp>(`${this.serverUrl}${hub_api.apiURLS.enterStart}`, { method: 'POST' });
		const okEnterStartResp = await handleErrors<EnterStartResp>(enterStartRespFn);
		return okEnterStartResp;
	}

	public async enterCompleteEP(state: string, hhpp: string) {
		const requestPayload: HubEnterCompleteReq = { state, hhpp };
		const enterCompleteRespFn = () =>
			hub_api.api<HubEnterCompleteResp>(`${this.serverUrl}${hub_api.apiURLS.enterComplete}`, requestOptions<HubEnterCompleteReq>(requestPayload));
		const okEnterCompleteResp = await handleErrors<EnterCompleteResp>(enterCompleteRespFn);
		if (okEnterCompleteResp === 'RetryFromStart') {
			return okEnterCompleteResp;
		} else {
			return okEnterCompleteResp.Entered;
		}
	}

	public async deactivateStartEP(accessToken: string): Promise<DeactivateStartResp> {
		const deactivateStartRespFn = () =>
			hub_api.api<HubDeactivateStartResp>(`${this.serverUrl}${hub_api.apiURLS.deactivateStart}`, {
				method: 'POST',
				headers: {
					Authorization: `Bearer ${accessToken}`,
				},
			});
		const okDeactivateStartResp = await handleErrors<DeactivateStartResp>(deactivateStartRespFn);
		return okDeactivateStartResp;
	}

	public async deactivateCompleteEP(state: string, hhpp: string, accessToken: string): Promise<DeactivateCompleteResp> {
		const requestPayload: HubDeactivateCompleteReq = { state, hhpp };
		const deactivateCompleteRespFn = () =>
			hub_api.api<HubDeactivateCompleteResp>(`${this.serverUrl}${hub_api.apiURLS.deactivateComplete}`, {
				...requestOptions<HubDeactivateCompleteReq>(requestPayload),
				headers: {
					...requestOptions<HubDeactivateCompleteReq>(requestPayload).headers,
					Authorization: `Bearer ${accessToken}`,
				},
			});
		const okDeactivateCompleteResp = await handleErrors<DeactivateCompleteResp>(deactivateCompleteRespFn);
		return okDeactivateCompleteResp;
	}
}

// Array of Hubs
type HubList = Array<Hub>;

// Exports
export { Hub, HubList };
