// Packages
import { config } from '@vue/test-utils';
import { mount } from '@vue/test-utils';
import { type MatrixClient } from 'matrix-js-sdk';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createI18n } from 'vue-i18n';

// Components
import Icon from '@hub-client/components/elements/Icon.vue';
import VotingWidget from '@hub-client/components/rooms/voting/VotingWidget.vue';

import { en } from '@hub-client/locales/en';
// Locales
import { nl } from '@hub-client/locales/nl';

// Logic
import { APIService } from '@hub-client/logic/core/apiService';

// Models
import { type TVotingWidgetMessageEventContent } from '@hub-client/models/events/voting/TVotingMessageEvent';
import {
	Poll,
	type PollOption,
	Scheduler,
	type SchedulerOption,
	type UserVote,
	VotingOptions,
	VotingWidgetType,
} from '@hub-client/models/events/voting/VotingTypes';

// Services
import { initMatrixService } from '@hub-client/services/matrix.service';

// Stores
import { usePubhubsStore } from '@hub-client/stores/pubhubs';
import { type Room } from '@hub-client/stores/rooms';

// Add to VotingWidget-test-setup.ts
config.global.mocks = {
	$t: (tKey) => tKey,
};

describe('VotingWidget functions', () => {
	let i18n;
	const fallbackLanguage = 'en';
	let room: Room;

	beforeEach(() => {
		setActivePinia(createPinia());

		initMatrixService({ getUser: vi.fn().mockReturnValue({ displayName: 'Test User' }) } as unknown as MatrixClient);
		// Options cloned from main code - see hub-client/src/i18n.ts
		i18n = createI18n({
			legacy: false,
			warnHtmlMessage: false,
			globalInjection: true,
			locale: fallbackLanguage,
			fallbackLocale: fallbackLanguage,
			messages: {
				nl: nl,
				en: en,
			},
		});

		// Mock access token before each test
		const pubhubs = usePubhubsStore();
		const accessTokenMock = vi.fn();
		pubhubs.Auth.getAccessToken = accessTokenMock;
		room = {
			roomId: 'testroom:example.org',
			filterRoomWidgetRelatedEvents: vi.fn().mockReturnValue([]),
		} as unknown as Room;
	});

	afterEach(() => {
		vi.resetAllMocks();
	});

	test('initializeVotesByOption initializes votes correctly for scheduler type', () => {
		// Use date of the system to test functions
		const date = new Date();
		const wrapper = mount(VotingWidget, {
			global: { plugins: [i18n] },
			props: {
				event: {
					content: {
						msgtype: 'pubhubs.voting_widget.widget',
						body: 'TEST',
						title: 'TEST',
						description: 'TEST',
						location: 'TEST',
						options: [
							{ id: 1, date: date },
							{ id: 2, date: date },
						],
						type: 'scheduler',
					},
					event_id: 'TEST',
				},
				room: room,
			},
		});
		// Call the function and test if it was called
		const initializeVotesByOptionSpy = vi.spyOn(wrapper.vm, 'initializeVotesByOption');
		const result = wrapper.vm.initializeVotesByOption(wrapper.vm.props.event.content.options);
		expect(initializeVotesByOptionSpy).toHaveBeenCalled();
		// Add array of expected votes
		const expectedVotes = [
			{
				optionId: 1,
				votes: [
					{ choice: 'yes', userVotes: [] },
					{ choice: 'maybe', userVotes: [] },
					{ choice: 'no', userVotes: [] },
					{ choice: 'redacted', userVotes: [] },
				],
			},
			{
				optionId: 2,
				votes: [
					{ choice: 'yes', userVotes: [] },
					{ choice: 'maybe', userVotes: [] },
					{ choice: 'no', userVotes: [] },
					{ choice: 'redacted', userVotes: [] },
				],
			},
		];
		// Check if votes are initialized correctly
		expect(result).toEqual(expectedVotes);
	});

	test('initializeVotesByOption initializes votes correctly for poll type', () => {
		// Mount the component 'VotingWidget' with props
		const wrapper = mount(VotingWidget, {
			global: { plugins: [i18n] },
			props: {
				event: {
					content: {
						msgtype: 'pubhubs.voting_widget.widget',
						body: 'TEST',
						title: 'TEST',
						description: 'TEST',
						location: 'TEST',
						options: [{ id: 1 }, { id: 2 }],
						type: 'poll',
					},
					event_id: 'TEST',
				},
				room: room,
			},
		});

		// Call the function
		const initializeVotesByOptionSpy = vi.spyOn(wrapper.vm, 'initializeVotesByOption');
		const result = wrapper.vm.initializeVotesByOption(wrapper.vm.props.event.content.options);
		expect(initializeVotesByOptionSpy).toHaveBeenCalled();
		// Add array of expected votes
		const expectedVotes = [
			{
				optionId: 1,
				votes: [
					{ choice: 'yes', userVotes: [] },
					{ choice: 'redacted', userVotes: [] },
				],
			},
			{
				optionId: 2,
				votes: [
					{ choice: 'yes', userVotes: [] },
					{ choice: 'redacted', userVotes: [] },
				],
			},
		];
		// Check if votes are initialized correctly
		expect(result).toEqual(expectedVotes);
	});

	test('removeRedactedVotes correctly removes redacted votes for scheduler type', () => {
		// Use date of the system to test functions
		const date = new Date();
		const votesByOption = new VotingOptions();
		votesByOption.options = [
			{
				optionId: 1,
				votes: [
					{ choice: 'yes', userVotes: [] as UserVote[] },
					{
						choice: 'maybe',
						userVotes: [
							{ userId: '2', time: '12:20' },
							{ userId: '3', time: '12:21' },
						],
					},
					{ choice: 'no', userVotes: [{ userId: '1', time: '12:34' }] },
					{
						choice: 'redacted',
						userVotes: [
							{ userId: '1', time: '13:57' },
							{ userId: '2', time: '1:30' },
							{ userId: '3', time: '23:37' },
						],
					},
				],
			},
			{
				optionId: 2,
				votes: [
					{ choice: 'yes', userVotes: [] as UserVote[] },
					{ choice: 'maybe', userVotes: [] as UserVote[] },
					{
						choice: 'no',
						userVotes: [
							{ userId: '2', time: '' },
							{ userId: '3', time: '' },
						],
					},
					{
						choice: 'redacted',
						userVotes: [
							{ userId: '1', time: '13:57' },
							{ userId: '2', time: '1:30' },
							{ userId: '3', time: '23:37' },
						],
					},
				],
			},
		];
		// Mount the component with the relevant events
		const wrapper = mount(VotingWidget, {
			global: { plugins: [i18n] },
			props: {
				event: {
					content: {
						msgtype: 'pubhubs.voting_widget.widget',
						body: 'TEST',
						title: 'TEST',
						description: 'TEST',
						location: 'TEST',
						options: [
							{ id: 1, date: date },
							{ id: 2, date: date },
						],
						type: 'scheduler',
					},
					event_id: 'TEST',
				},
				room: room,
			},
		});
		// Set the votesByOption field of the mocked component (cant do this when mounting)
		votesByOption.removeRedactedVotes();
		wrapper.vm.votesByOption = votesByOption;
		// Add array of expected votes
		const expectedVotes = [
			{
				optionId: 1,
				votes: [
					{ choice: 'yes', userVotes: [] },
					{
						choice: 'maybe',
						userVotes: [
							{ userId: '2', time: '12:20' },
							{ userId: '3', time: '12:21' },
						],
					},
					{ choice: 'no', userVotes: [{ userId: '1', time: '12:34' }] },
					{ choice: 'redacted', userVotes: [] },
				],
			},
			{
				optionId: 2,
				votes: [
					{ choice: 'yes', userVotes: [] },
					{ choice: 'maybe', userVotes: [] },
					{
						choice: 'no',
						userVotes: [
							{ userId: '2', time: '' },
							{ userId: '3', time: '' },
						],
					},
					{ choice: 'redacted', userVotes: [] },
				],
			},
		];
		// Check if votes are initialized correctly
		expect(wrapper.vm.votesByOption.options).toEqual(expectedVotes);
	});

	test('removeRedactedVotes correctly removes redacted votes for poll type', () => {
		// Use date of the system to test functions
		const date = new Date();
		const votesByOption = new VotingOptions();
		votesByOption.options = [
			{
				optionId: 1,
				votes: [
					{ choice: 'yes', userVotes: [{ userId: '12', time: '12:30' }] },
					{
						choice: 'redacted',
						userVotes: [
							{ userId: '1', time: '13:57' },
							{ userId: '2', time: '1:30' },
							{ userId: '3', time: '23:37' },
						],
					},
				],
			},
			{
				optionId: 2,
				votes: [
					{ choice: 'yes', userVotes: [{ userId: '1', time: '00:12' }] },
					{
						choice: 'redacted',
						userVotes: [
							{ userId: '1', time: '13:57' },
							{ userId: '2', time: '1:30' },
							{ userId: '3', time: '23:37' },
						],
					},
				],
			},
		];

		// Mount the component with the relevant events
		const wrapper = mount(VotingWidget, {
			global: { plugins: [i18n] },
			props: {
				event: {
					content: {
						msgtype: 'pubhubs.voting_widget.widget',
						body: 'TEST',
						title: 'TEST',
						description: 'TEST',
						location: 'TEST',
						options: [
							{ id: 1, date: date },
							{ id: 2, date: date },
						],
						type: 'Poll',
					},
					event_id: 'TEST',
				},
				room: room,
			},
		});

		// Set the votesByOption field of the mocked component (cant do this when mounting)
		votesByOption.removeRedactedVotes();
		wrapper.vm.votesByOption = votesByOption;
		// Add array of expected votes
		const expectedVotes = [
			{
				optionId: 1,
				votes: [
					{ choice: 'yes', userVotes: [{ userId: '12', time: '12:30' }] },
					{ choice: 'redacted', userVotes: [] },
				],
			},
			{
				optionId: 2,
				votes: [
					{ choice: 'yes', userVotes: [{ userId: '1', time: '00:12' }] },
					{ choice: 'redacted', userVotes: [] },
				],
			},
		];
		// Check if votes are initialized correctly
		expect(wrapper.vm.votesByOption.options).toEqual(expectedVotes);
	});

	test('updateVotingWidgetWithEvent correctly updates the votingWidget for poll RADIO type', () => {
		// Use date of the system to test functions
		const date = new Date();
		// Mount the component with the relevant events
		const wrapper = mount(VotingWidget, {
			global: { plugins: [i18n] },
			props: {
				event: {
					content: {
						voting_type: 'radio',
						msgtype: 'pubhubs.voting_widget.widget',
						body: 'TEST',
						title: 'TEST',
						description: 'TEST',
						location: 'TEST',
						options: [
							{ id: 1, date: date },
							{ id: 2, date: date },
						],
						type: 'poll',
					},
					event_id: 'TEST',
				},
				room: room,
			},
		});
		const replyEventRadioHasNotVoted = {
			sender: 'TEST',
			content: {
				msgtype: 'pubhubs.voting_widget.vote',
				'm.relates_to': {
					event_id: 'TEST',
					rel_type: 'TEST',
				},
				optionId: 1,
				vote: 'yes',
			},
		};
		const replyEventRadioHasVoted = {
			sender: 'TEST',
			content: {
				msgtype: 'pubhubs.voting_widget.vote',
				'm.relates_to': {
					event_id: 'TEST',
					rel_type: 'TEST',
				},
				optionId: 2,
				vote: 'yes',
			},
		};
		// Send the first event and check if 'votesByOption' has been edited correctly
		wrapper.vm.updateVotingWidgetWithEvent(replyEventRadioHasNotVoted);
		expect(wrapper.vm.votesByOption.options[0].votes[0].userVotes[0].userId).toBe('TEST');

		// Send the second event and check if 'votesByOption' has been edited correctly
		wrapper.vm.updateVotingWidgetWithEvent(replyEventRadioHasVoted);
		expect(wrapper.vm.votesByOption.options[1].votes[0].userVotes[0].userId).toBe('TEST');
		expect(wrapper.vm.votesByOption.options[0].votes[0].userVotes).toStrictEqual([]);
	});

	test('updateVotingWidgetWithEvent correctly updates the votingWidget for poll CHECKBOX type', () => {
		// Use date of the system to test functions
		const date = new Date();
		// Mount the component with the relevant events
		const wrapper = mount(VotingWidget, {
			global: { plugins: [i18n] },
			props: {
				event: {
					content: {
						voting_type: 'checkbox',
						msgtype: 'pubhubs.voting_widget.widget',
						body: 'TEST',
						title: 'TEST',
						description: 'TEST',
						location: 'TEST',
						options: [
							{ id: 1, date: date },
							{ id: 2, date: date },
						],
						type: 'poll',
					},
					event_id: 'TEST',
				},
				room: room,
			},
		});
		// Event when a user has not voted yet
		const replyEventCheckboxHasNotVoted = {
			sender: 'TEST',
			content: {
				msgtype: 'pubhubs.voting_widget.vote',
				'm.relates_to': {
					event_id: 'TEST',
					rel_type: 'TEST',
				},
				optionId: 1,
				vote: 'yes',
			},
		};
		// Event when a user has already voted
		const replyEventCheckboxHasVoted = {
			sender: 'TEST',
			content: {
				msgtype: 'pubhubs.voting_widget.vote',
				'm.relates_to': {
					event_id: 'TEST',
					rel_type: 'TEST',
				},
				optionId: 2,
				vote: 'yes',
			},
		};
		// Send the first event and check if 'votesByOption' has been edited correctly
		wrapper.vm.updateVotingWidgetWithEvent(replyEventCheckboxHasNotVoted);
		expect(wrapper.vm.votesByOption.options[0].votes[0].userVotes[0].userId).toBe('TEST');

		// Send the second event and check if 'votesByOption' has been edited correctly
		wrapper.vm.updateVotingWidgetWithEvent(replyEventCheckboxHasVoted);
		expect(wrapper.vm.votesByOption.options[1].votes[0].userVotes[0].userId).toBe('TEST');
	});
});

describe('Back end functions', () => {
	beforeEach(() => {
		setActivePinia(createPinia());
	});

	afterEach(() => {
		vi.resetAllMocks();
	});

	test('addPoll', () => {
		const addPollSpy = vi.spyOn(usePubhubsStore(), 'addPoll');

		// Define a mock sendEvent function
		const sendEventMock = vi.fn();
		initMatrixService({ sendMessage: sendEventMock } as unknown as MatrixClient);

		const roomId = 'roomId';

		const poll = new Poll('Poll Test Title', 'Poll Test Description?', false, ['1', '2', '3']);

		usePubhubsStore().addPoll(roomId, poll);

		// Expect addPoll to be called with specific parameters
		expect(addPollSpy).toHaveBeenCalledWith(roomId, poll);
		// Expect sendEvent to be called with specific parameters
		expect(sendEventMock).toHaveBeenCalledWith(roomId, null, {
			msgtype: 'pubhubs.voting_widget.widget',
			body: poll.title,
			title: poll.title,
			description: poll.description,
			options: poll.options,
			type: poll.type,
			showVotesBeforeVoting: poll.showVotesBeforeVoting,
		});
	});

	test('addScheduler', () => {
		const addPollSpy = vi.spyOn(usePubhubsStore(), 'addScheduler');

		// Define a mock sendEvent function
		const sendEventMock = vi.fn();
		initMatrixService({ sendMessage: sendEventMock } as unknown as MatrixClient);

		const roomId = 'roomId';
		const scheduler = new Scheduler(
			'Scheduler Test Title',
			'Scheduler Test Description',
			'Scheduler Test Location',
			['1', '2', '3'],
			false,
			VotingWidgetType.SCHEDULER,
		);

		usePubhubsStore().addScheduler(roomId, scheduler);

		// Expect addPoll to be called with specific parameters
		expect(addPollSpy).toHaveBeenCalledWith(roomId, scheduler);
		// Expect sendEvent to be called with specific parameters
		expect(sendEventMock).toHaveBeenCalledWith(roomId, null, {
			msgtype: 'pubhubs.voting_widget.widget',
			body: scheduler.title,
			title: scheduler.title,
			description: scheduler.description,
			location: scheduler.location,
			options: [], // Only expect options with status FILLED
			type: scheduler.type,
			showVotesBeforeVoting: scheduler.showVotesBeforeVoting,
		});
	});

	// The vote relates to the widget message, so it goes over the client-server api without a local
	// echo - see `APIService.sendRoomEvent`.
	test('addVote', async () => {
		const addVoteSpy = vi.spyOn(usePubhubsStore(), 'addVote');

		const sendEventMock = vi.fn();
		initMatrixService({ sendEvent: sendEventMock, makeTxnId: () => 'txn-1' } as unknown as MatrixClient);
		const sendRoomEvent = vi.spyOn(APIService, 'sendRoomEvent').mockResolvedValue({ event_id: '$sent:example.org' });

		const roomId = 'roomId';
		const eventId = 'eventId';
		const optionId = 1;
		const vote = 'yes';

		await usePubhubsStore().addVote(roomId, eventId, optionId, vote);

		expect(addVoteSpy).toHaveBeenCalledWith(roomId, eventId, optionId, vote);

		expect(sendEventMock).not.toHaveBeenCalled();
		expect(sendRoomEvent).toHaveBeenCalledWith(
			roomId,
			'pubhubs.voting_widget.reply',
			{
				msgtype: 'pubhubs.voting_widget.vote',
				optionId: optionId,
				vote: vote,
				'm.relates_to': {
					event_id: eventId,
					rel_type: 'pubhubs.voting_widget.vote',
				},
			},
			'txn-1',
		);
	});
});

describe('interfaces', () => {
	beforeEach(() => {
		setActivePinia(createPinia());
	});

	afterEach(() => {
		vi.resetAllMocks();
	});

	test('TVotingWidgetMessageEventContent Poll - Radio', () => {
		// Create a sample data object for Poll
		const data: TVotingWidgetMessageEventContent = {
			msgtype: 'pubhubs.voting_widget.widget',
			title: 'Test Title',
			description: 'Test Description',
			options: ['Option 1', 'Option 2'],
			type: VotingWidgetType.POLL,
		};

		// Expect the data object to match the interface structure
		expect(data).toEqual({
			msgtype: expect.any(String),
			title: expect.any(String),
			description: expect.any(String),
			options: expect.arrayContaining([expect.any(String)]),
			type: 'poll',
		});
	});

	test('TVotingWidgetMessageEventContent Poll - Checkbox', () => {
		// Create a sample data object for Poll
		const data: TVotingWidgetMessageEventContent = {
			msgtype: 'pubhubs.voting_widget.widget',
			title: 'Test Title',
			description: 'Test Description',
			options: ['Option 1', 'Option 2'],
			type: VotingWidgetType.POLL,
		};

		// Expect the data object to match the interface structure
		expect(data).toEqual({
			msgtype: expect.any(String),
			title: expect.any(String),
			description: expect.any(String),
			options: expect.arrayContaining([expect.any(String)]),
			type: 'poll',
		});
	});

	test('TVotingWidgetMessageEventContent Scheduler', () => {
		// Create a sample data object for Scheduler
		const data: TVotingWidgetMessageEventContent = {
			msgtype: 'pubhubs.voting_widget.widget',
			title: 'Test Title',
			description: 'Test Description',
			location: 'Test Location',
			options: ['Option 1', 'Option 2'],
			type: VotingWidgetType.SCHEDULER,
		};

		// Expect the data object to match the interface structure
		expect(data).toEqual({
			msgtype: expect.any(String),
			title: expect.any(String),
			description: expect.any(String),
			location: expect.any(String),
			options: expect.arrayContaining([expect.any(String)]),
			type: 'scheduler',
		});
	});

	test('M_PollMessageOptions', () => {
		// Create a sample data object
		const data: PollOption = {
			id: 1,
			title: 'Poll Option',
		};

		// Expect the data object to match the interface structure
		expect(data).toEqual({
			id: expect.any(Number),
			title: expect.any(String),
		});
	});

	test('M_SchedulerMessageOptions', () => {
		// Create a sample data object
		const data: SchedulerOption = {
			id: 1,
			startTime: new Date(),
			endTime: new Date(),
		};

		// Expect the data object to match the interface structure
		expect(data).toEqual({
			id: expect.any(Number),
			startTime: expect.any(Date),
			endTime: expect.any(Date),
		});
	});

	describe('enums', () => {
		beforeEach(() => {
			setActivePinia(createPinia());
		});

		afterEach(() => {
			vi.resetAllMocks();
		});

		test('VotingWidgetType', () => {
			expect(VotingWidgetType.POLL).toBe('poll');
			expect(VotingWidgetType.SCHEDULER).toBe('scheduler');
		});
	});
});
